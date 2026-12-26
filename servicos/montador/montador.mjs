#!/usr/bin/env node
/**
 * Montador de sites do Garimpo. Roda no seu computador, fora do Docker, ao lado do
 * T3 Code: pega na fila do Garimpo os sites pedidos, manda o T3 Code escrever cada um
 * com a sua assinatura (Claude, Gemini ou ChatGPT) e devolve a página para você aprovar.
 *
 * As senhas e contas ficam só no T3 Code; aqui não passa nenhuma. Cada conversa roda no
 * projeto "Sites do Garimpo", no modo mais restrito do T3 Code: a IA olha as fotos e
 * escreve. Para rodar comando ou mexer em arquivo ela teria de pedir, e aqui ninguém aceita.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const CONFIG = process.env.MONTADOR_CONFIG || path.join(AQUI, ".local", "config.json");
const T3 = process.env.T3CODE_HOME || path.join(os.homedir(), ".t3");
const T3_CMD = path.join(T3, "bin", process.platform === "win32" ? "t3.cmd" : "t3");
const MODO = "approval-required";
const LIMITE_MIN = 15;
/** Raciocínio muito alto ou máximo pode passar bem dos 15 minutos. */
const LIMITE_MIN_PENSANDO = 40;
const NIVEIS = ["low", "medium", "high", "xhigh", "max"];

/** No T3 Code o ChatGPT se chama Codex e o Gemini vem pelo Antigravity. */
const IAS = [
  { id: "claude", nome: "Claude", arquivo: "claudeAgent", prefere: "claude-sonnet-5-5", modelos: /^claude-/ },
  { id: "gemini", nome: "Gemini", arquivo: "antigravity", prefere: "gemini-4-neon", modelos: /^gemini-(?!pro-orchestrator)/, limites: /^gemini/ },
  { id: "chatgpt", nome: "ChatGPT", arquivo: "codex", prefere: "gpt-6.2-sol", modelos: /^gpt-/ },
];

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const diz = (t) => console.log(`${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}  ${t}`);
let ultimoAviso = "";
/** Aviso que pode se repetir a cada volta: aparece uma vez só. */
const avisa = (t) => {
  if (t && t !== ultimoAviso) diz(t);
  ultimoAviso = t;
};
const lerJson = (arquivo) => {
  try {
    return JSON.parse(readFileSync(arquivo, "utf8"));
  } catch {
    return null;
  }
};

class Espera extends Error {}

// ------------------------------------------------------------------ configuração

/** O Garimpo costuma estar neste mesmo computador: acha a porta para a pessoa só apertar Enter. */
async function acharGarimpo() {
  for (const porta of [3100, 3000]) {
    const url = `http://localhost:${porta}`;
    const d = await fetch(`${url}/api/v1`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json(), () => null);
    if (d && "ok" in d) return url;
  }
  return "http://localhost:3000";
}

async function configurar() {
  const c = lerJson(CONFIG) ?? {};
  if (!c.endereco || !c.chave) {
    if (!process.stdin.isTTY) throw new Error("Falta configurar: abra o montador numa janela para colar o endereço e a chave.");
    const r = createInterface({ input: process.stdin, output: process.stdout });
    console.log("Primeira vez. No Garimpo, abra Conexões → IA → Como ligar o montador.\n");
    const padrao = c.endereco || (await acharGarimpo());
    for (;;) {
      c.endereco = ((await r.question(`Endereço do Garimpo. Aperte Enter para usar ${padrao}: `)).trim() || padrao).replace(/\/+$/, "");
      if (/^https?:\/\/[^\s/]+$/.test(c.endereco)) break;
      console.log("O endereço começa com http:// e não leva nada depois da porta. Exemplo: http://localhost:3000");
    }
    for (;;) {
      c.chave = (await r.question("Cole a chave do montador (gar_...): ")).trim();
      if (/^gar_[A-Za-z0-9]+$/.test(c.chave)) break;
      console.log("Isso não parece a chave. Ela começa com gar_");
    }
    r.close();
  }
  c.id ||= randomUUID();
  c.pasta ||= path.join(os.homedir(), "garimpo-sites");
  guardar(c);
  return c;
}

function guardar(c) {
  mkdirSync(path.dirname(CONFIG), { recursive: true });
  writeFileSync(CONFIG, JSON.stringify(c, null, 2), { mode: 0o600 });
}

// ------------------------------------------------------------------ T3 Code

const seguro = (a) => {
  if (/["%^&|<>!\r\n]/.test(a)) throw new Error(`Argumento inválido: ${a}`);
  return `"${a}"`;
};

/** Roda o comando t3. O texto longo vai pela entrada, nunca na linha de comando. */
function t3(args, { entrada = "", minutos = 1 } = {}) {
  return new Promise((resolver, recusar) => {
    const op = { cwd: cfg.pasta, windowsHide: true };
    const p =
      process.platform === "win32"
        ? spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `"${[T3_CMD, ...args].map(seguro).join(" ")}"`], { ...op, windowsVerbatimArguments: true })
        : spawn(T3_CMD, args, op);
    let saida = "";
    let erro = "";
    let estourou = false;
    const relogio = setTimeout(() => {
      estourou = true;
      // Encerra só o comando que este programa abriu (e os filhos dele).
      if (process.platform === "win32") spawnSync("taskkill", ["/T", "/F", "/PID", String(p.pid)], { windowsHide: true });
      else p.kill();
    }, minutos * 60_000);
    p.stdout.setEncoding("utf8").on("data", (d) => (saida += d));
    p.stderr.setEncoding("utf8").on("data", (d) => (erro += d));
    p.on("error", (e) => (clearTimeout(relogio), recusar(e)));
    p.on("close", (codigo) => (clearTimeout(relogio), resolver({ codigo, saida, erro, estourou })));
    p.stdin.on("error", () => {});
    p.stdin.end(entrada);
  });
}

function t3Aberto() {
  const s = lerJson(path.join(T3, "userdata", "server-runtime.json"));
  if (!s?.pid) return false;
  try {
    process.kill(s.pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

const ajustes = path.join(T3, "userdata", "settings.json");
const restrito = () => lerJson(ajustes)?.projectSettingsOverrides?.[cfg.projeto]?.defaultRuntimeMode === MODO;

/** O projeto dos sites no T3 Code, sempre no modo restrito. Sem isso, nenhum site é pedido. */
async function garantirProjeto() {
  mkdirSync(cfg.pasta, { recursive: true });
  if (!cfg.projeto) {
    const r = await t3(["project", "add", cfg.pasta, "--title", "Sites do Garimpo"]);
    cfg.projeto = `${r.saida}${r.erro}`.match(/Added project ([0-9a-f-]{36})/)?.[1];
    if (!cfg.projeto && /already exists/i.test(r.erro + r.saida)) {
      const l = await t3(["thread", "list", "--project", cfg.pasta, "--json"]);
      try {
        cfg.projeto = JSON.parse(l.saida)[0]?.projectId;
      } catch {
        /* sem conversa nenhuma: cai no aviso abaixo */
      }
    }
    if (!cfg.projeto) throw new Espera("Não consegui criar o projeto “Sites do Garimpo” no T3 Code. Se ele já existir lá, apague e abra o montador de novo.");
    guardar(cfg);
  }
  if (restrito()) return;
  const s = lerJson(ajustes) ?? (existsSync(ajustes) ? null : {});
  if (!s) throw new Espera("Não consegui ler os ajustes do T3 Code para limitar o que a IA pode fazer. Nenhum site será pedido.");
  s.projectSettingsOverrides = { ...s.projectSettingsOverrides, [cfg.projeto]: { ...s.projectSettingsOverrides?.[cfg.projeto], defaultRuntimeMode: MODO, enableAgentBrowserAccess: false, enableAgentDeviceAccess: false } };
  writeFileSync(`${ajustes}.garimpo`, `${JSON.stringify(s, null, 2)}\n`);
  renameSync(`${ajustes}.garimpo`, ajustes);
  // O T3 Code percebe a mudança no arquivo em instantes.
  await espera(3000);
  if (!restrito()) throw new Espera("O T3 Code não aceitou o limite de permissões do projeto “Sites do Garimpo”. Nenhum site será pedido.");
  diz("Projeto “Sites do Garimpo” pronto no T3 Code, no modo restrito.");
}

// ------------------------------------------------------------------ como está cada IA

/** A opção de raciocínio do modelo. Cada IA dá um nome a ela: effort, thought_level, reasoningEffort. */
function opcaoDeRaciocinio(modelo) {
  const o = modelo?.capabilities?.optionDescriptors?.find((d) => d.type === "select" && (d.role === "reasoning" || ["effort", "reasoningEffort", "thought_level"].includes(d.id)));
  const niveis = NIVEIS.filter((n) => o?.options?.some((x) => x.id === n));
  if (!niveis.length) return null;
  const padrao = o.options.find((x) => x.isDefault)?.id ?? o.currentValue;
  return { id: o.id, niveis, padrao: niveis.includes(padrao) ? padrao : niveis[Math.min(1, niveis.length - 1)] };
}

/** IA que bateu no limite agora há pouco: descansa até a hora de voltar. */
const descanso = new Map();

function lerIas() {
  return IAS.map((ia) => {
    const c = lerJson(path.join(T3, "caches", `${ia.arquivo}.json`));
    const r = { id: ia.id, pronta: false, motivo: null, plano: null, limites: [], modelo: ia.prefere, modelos: [] };
    if (!c) return { ...r, motivo: "O T3 Code ainda não conhece esta IA. Conecte em Settings → Providers." };
    r.modelos = (c.models ?? [])
      .filter((m) => ia.modelos.test(m.slug))
      .map((m) => {
        const o = opcaoDeRaciocinio(m);
        return { id: String(m.slug), nome: String(m.name), ...(o ? { raciocinio: { niveis: o.niveis, padrao: o.padrao } } : {}) };
      })
      .slice(0, 30);
    if (r.modelos.length && !r.modelos.some((m) => m.id === ia.prefere)) r.modelo = r.modelos[0].id;
    r.plano = c.auth?.label ? String(c.auth.label).replace(" Subscription", "").replace("Google account", "Conta Google").slice(0, 80) : null;
    r.limites = (c.usageLimits?.windows ?? [])
      .filter((w) => typeof w.usedPercent === "number" && (!ia.limites || ia.limites.test(w.id)))
      .map((w) => {
        const voltou = w.resetsAt && new Date(w.resetsAt) < new Date();
        return { nome: w.kind === "weekly" ? "da semana" : w.windowDurationMins ? `de ${Math.round(w.windowDurationMins / 60)} horas` : "do plano", usado: voltou ? 0 : Math.max(0, Math.min(100, w.usedPercent)), volta: voltou || !w.resetsAt ? null : w.resetsAt };
      })
      .slice(0, 8);
    const d = descanso.get(ia.id);
    if (d && d <= Date.now()) descanso.delete(ia.id);
    if (c.enabled === false) r.motivo = "Desligada no T3 Code (Settings → Providers).";
    else if (c.installed === false) r.motivo = "O programa dela não está instalado. O T3 Code instala em Settings → Providers.";
    else if (c.auth?.status === "unauthenticated") r.motivo = "Falta entrar na conta no T3 Code (Settings → Providers).";
    else if (c.status === "error") r.motivo = "O T3 Code não conseguiu abrir esta IA. Veja em Settings → Providers.";
    else if (descanso.has(ia.id)) r.motivo = `Chegou no limite do plano. Tento de novo ${quando(descanso.get(ia.id))}.`;
    else r.pronta = true;
    return r;
  });
}

const quando = (ms) => new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", " às");

/** Limite cheio: descansa até a volta que o T3 Code informa, ou meia hora se ele não souber. */
function descansar(id) {
  const cheios = lerIas().find((i) => i.id === id).limites.filter((l) => l.usado >= 95 && l.volta).map((l) => new Date(l.volta).getTime());
  descanso.set(id, cheios.length ? Math.max(...cheios) : Date.now() + 30 * 60_000);
}

// ------------------------------------------------------------------ Garimpo

async function garimpo(caminho, corpo) {
  let r;
  try {
    r = await fetch(`${cfg.endereco}/api/v1/montador/${caminho}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${cfg.chave}` }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(200_000) });
  } catch {
    throw new Espera(`Não achei o Garimpo em ${cfg.endereco}. Ele está ligado? Continuo tentando.`);
  }
  const d = await r.json().catch(() => null);
  if (r.status === 401 || r.status === 403) {
    delete cfg.chave;
    guardar(cfg);
    throw new Error("A chave do montador não vale mais. Crie outra no Garimpo (Conexões → IA) e abra o montador de novo.");
  }
  if (!r.ok || !d?.ok) throw new Espera(d?.mensagem ?? `O Garimpo respondeu ${r.status}. Continuo tentando.`);
  return d;
}

/** Entrega com insistência: se o Garimpo reiniciar bem nessa hora, o site pronto não se perde. */
async function entregar(trabalho, corpo) {
  for (let i = 0; ; i++) {
    try {
      return await garimpo(trabalho, corpo);
    } catch (e) {
      if (!(e instanceof Espera) || i >= 20) throw e;
      avisa(e.message);
      await espera(15_000);
    }
  }
}

// ------------------------------------------------------------------ montar um site

const fazendo = new Set();
const EH_LIMITE = /usage limit|rate.?limit|hit your .{0,20}limit|limit (reached|exceeded)|quota|resource.?exhausted|too many requests/i;

async function montar(t) {
  const ia = IAS.find((i) => i.id === t.ia);
  const modelo = lerIas().find((i) => i.id === t.ia).modelos.find((m) => m.id === t.modelo)?.nome ?? ia.nome;
  const pasta = path.join(cfg.pasta, t.trabalho);
  const inicio = Date.now();
  diz(`${t.negocio}: ${modelo} começou.`);
  const falhou = async (tipo, motivo) => {
    diz(`${t.negocio}: ${motivo}`);
    await entregar(t.trabalho, { falhou: tipo, motivo });
  };
  try {
    if (!/^[0-9a-f-]{36}$/.test(t.trabalho)) throw new Error("trabalho inválido");
    mkdirSync(pasta, { recursive: true });
    for (const i of t.imagens) if (/^(logo|foto_\d{1,2})\.jpg$/.test(i.nome)) writeFileSync(path.join(pasta, i.nome), Buffer.from(i.base64, "base64"));
    if (!restrito()) return await falhou("espera", "O projeto do T3 Code perdeu o modo restrito. Refaço o ajuste antes de continuar.");

    const titulo = `Site - ${t.negocio.replace(/[^\p{L}\p{N} .-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "lead"}`;
    const cache = lerJson(path.join(T3, "caches", `${ia.arquivo}.json`));
    const opcao = opcaoDeRaciocinio(cache?.models?.find((m) => m.slug === t.modelo));
    const pensar = opcao?.niveis.includes(t.raciocinio) ? ["--option", `${opcao.id}=${t.raciocinio}`] : [];
    const minutos = ["xhigh", "max"].includes(t.raciocinio) ? LIMITE_MIN_PENSANDO : LIMITE_MIN;
    const r = await t3(["thread", "start", cfg.projeto, "-", "--provider", cache?.instanceId ?? ia.arquivo, "--model", t.modelo, ...pensar, "--title", titulo, "--wait", "--json"], { entrada: t.texto, minutos });
    if (r.estourou) {
      if (lerIas().find((i) => i.id === t.ia).limites.some((l) => l.usado >= 99)) {
        descansar(t.ia);
        return await falhou("espera", `O ${ia.nome} chegou no limite do plano no meio do site.`);
      }
      return await falhou("erro", `O ${ia.nome} passou de ${minutos} minutos sem terminar. A conversa ficou aberta no T3 Code; pare por lá se ela continuar.`);
    }
    let d = null;
    try {
      d = JSON.parse(r.saida.trim().split("\n").at(-1));
    } catch {
      /* sem resposta em JSON: o motivo está em r.erro */
    }
    const erro = String(d?.error ?? r.erro ?? "").trim();
    if (d?.status === "completed" && d.reply) {
      const e = await entregar(t.trabalho, { resposta: d.reply, modelo });
      diz(e.aceito ? `${t.negocio}: pronto em ${Math.max(1, Math.round((Date.now() - inicio) / 60_000))} min. Aprove no Garimpo.` : `${t.negocio}: ${e.motivo}`);
    } else if (d?.status === "waiting") await falhou("erro", `O ${ia.nome} pediu uma permissão em vez de escrever o site, e o montador não dá permissão nenhuma.`);
    else if (EH_LIMITE.test(erro)) {
      descansar(t.ia);
      await falhou("espera", `O ${ia.nome} chegou no limite do plano. O site volta para a fila.`);
    } else if (/No running T3 Code server|Could not reach the T3 Code server/i.test(erro)) await falhou("espera", "O T3 Code fechou no meio. O site volta para a fila.");
    else await falhou("erro", `O ${ia.nome} parou com erro: ${erro.split("\n")[0].slice(0, 250) || "sem explicação"}`);
  } catch (e) {
    diz(`${t.negocio}: ${e.message}`);
    if (!(e instanceof Espera)) await entregar(t.trabalho, { falhou: "erro", motivo: `O montador não conseguiu: ${e.message}`.slice(0, 400) }).catch(() => {});
  } finally {
    fazendo.delete(t.trabalho);
    // Só a pasta de fotos que este programa criou para este site.
    if (/^[0-9a-f-]{36}$/.test(t.trabalho)) rmSync(pasta, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------ laço principal

/** Fotos de sites que ficaram pela metade quando a janela foi fechada, com mais de um dia. */
function limparRestos() {
  if (!existsSync(cfg.pasta)) return;
  for (const nome of readdirSync(cfg.pasta)) {
    const p = path.join(cfg.pasta, nome);
    if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(nome) && Date.now() - statSync(p).mtimeMs > 86_400_000) rmSync(p, { recursive: true, force: true });
  }
}

/**
 * Um montador por configuração neste computador. Duas janelas teriam o mesmo id e
 * ficariam devolvendo e refazendo os sites uma da outra, gastando a assinatura.
 * O canal local some sozinho quando o programa fecha.
 */
async function trancar() {
  const nome = `garimpo-montador-${createHash("sha1").update(path.resolve(CONFIG)).digest("hex").slice(0, 12)}`;
  const onde = process.platform === "win32" ? `\\\\.\\pipe\\${nome}` : path.join(os.tmpdir(), `${nome}.sock`);
  const aberto = await new Promise((r) => {
    const c = net.connect(onde, () => (c.destroy(), r(true)));
    c.on("error", () => r(false));
  });
  if (aberto) return false;
  if (process.platform !== "win32") rmSync(onde, { force: true });
  return new Promise((r) => {
    const s = net.createServer((c) => c.destroy());
    s.on("error", () => r(false));
    s.listen(onde, () => r(true));
  });
}

if (!(await trancar())) {
  console.error("\nO montador já está aberto neste computador. Use a outra janela.");
  process.exit(1);
}
const cfg = await configurar();
limparRestos();
console.log(`\nMontador de sites ligado em ${cfg.endereco}\nDeixe esta janela aberta. Para parar, feche.\n`);

for (;;) {
  let pegou = false;
  try {
    let aviso = null;
    if (!existsSync(T3_CMD)) aviso = "O T3 Code não está instalado neste computador (ou nunca foi aberto).";
    else if (!t3Aberto()) aviso = "O T3 Code está fechado. Abra para os sites continuarem.";
    else {
      try {
        await garantirProjeto();
      } catch (e) {
        aviso = e.message;
      }
    }
    const ias = lerIas().map((i) => (aviso ? { ...i, pronta: false, motivo: aviso } : i));
    const { trabalho } = await garimpo("pegar", { id: cfg.id, computador: os.hostname(), aviso, ias, fazendo: [...fazendo] });
    avisa(aviso ?? "");
    if (trabalho) {
      pegou = true;
      fazendo.add(trabalho.trabalho);
      void montar(trabalho);
    }
  } catch (e) {
    if (!(e instanceof Espera)) {
      console.error(`\n${e.message}`);
      process.exit(1);
    }
    avisa(e.message);
  }
  if (!pegou) await espera(8000);
}
