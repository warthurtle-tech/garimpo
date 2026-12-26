import "server-only";

import { avisarDono, avisoAtendimento } from "@/lib/bot/avisos";
import { pensar, viciosAtivos } from "@/lib/bot/cerebro";
import { configBot, promptDo, type ConfigBot, type Roteiro } from "@/lib/bot/config";
import { pausarBot, soltarVez } from "@/lib/bot/fila";
import { juntarMensagens, lerMarcadores, mensagemRepetida, montarFicha, passarListaNegra, precosDoTexto, primeiroNome, ROTEIRO_ENCARTE, separarBaloes, tempoDigitando, type Cobranca } from "@/lib/bot/texto";
import { linkParaCliente } from "@/lib/cloudflare-pages";
import { configConversa, enderecoPublico, soLocal } from "@/lib/config";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";
import { db } from "@/lib/db";
import type { MensagemIa } from "@/lib/ia/modelo";
import { avancarEtapa, moverEtapa, registrarEvento } from "@/lib/negocios";
import { mesmoNumero } from "@/lib/telefone";
import { whatsapp, WhatsappIndisponivel } from "@/lib/whatsapp";

/**
 * Um turno do bot numa conversa: o caminho do n8n, do "Juntar mensagens"
 * até "Conferir envio" e as ações dos marcadores.
 */

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BOT = (cfg: ConfigBot) => ({ agente: "BOT", agenteNome: cfg.nomeAssistente || "Bot" });

type EventoConversa = { id: string; tipo: string; texto: string; transcricao: string | null; midia: string | null; automatica: boolean; externoId: string | null; criadoEm: Date; agente: string };

/** Texto que entra no atendimento: a mensagem escrita ou a transcrição do áudio. */
function textoDe(e: EventoConversa) {
  if (e.midia === "audio") {
    if (e.tipo === "MENSAGEM_ENVIADA") return e.transcricao || "[áudio]";
    return e.transcricao ? `[áudio transcrito] ${e.transcricao}` : "[O contato enviou um áudio que não deu pra entender]";
  }
  return e.texto;
}

export async function historicoDe(negocioId: string) {
  const eventos = await db.evento.findMany({
    where: { negocioId, tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } },
    orderBy: { criadoEm: "desc" },
    take: 120,
    select: { id: true, tipo: true, texto: true, transcricao: true, midia: true, automatica: true, externoId: true, criadoEm: true, agente: true },
  });
  return eventos.reverse();
}

const paraIa = (es: EventoConversa[]): MensagemIa[] =>
  es.filter((e) => !(e.tipo === "RESPOSTA_RECEBIDA" && e.automatica)).map((e) => ({ papel: e.tipo === "RESPOSTA_RECEBIDA" ? "usuario" : "assistente", texto: textoDe(e) }));

/** Link da prévia mais recente que o cliente consegue abrir: aprovada, no prazo e com endereço público. */
export async function linkPrevia(negocioId: string) {
  const p = await db.previa.findFirst({ where: { negocioId, status: { not: "DESCARTADA" }, aConferir: false, expiraEm: { gt: new Date() } }, orderBy: { criadoEm: "desc" }, select: { slug: true, linkPublico: true } });
  const link = p && (await linkParaCliente(p));
  return link && !soLocal(link) ? link : null;
}

export async function fichaDo(negocioId: string, tipo: string) {
  const n = await db.negocio.findUnique({ where: { id: negocioId }, select: { nome: true, categoria: true, cidade: true, site: true, instagram: true, nota: true, avaliacoes: true, observacoes: true, origem: true } });
  if (!n) return null;
  const previa = await linkPrevia(negocioId);
  // Quem chamou pelo WhatsApp não tem ficha (o nome do card é o do WhatsApp): só quem veio do Rastro/cadastro ou foi abordado
  if (n.origem === "whatsapp" && tipo !== "prospeccao" && !previa) return null;
  return montarFicha({ ...n, observacoes: n.observacoes?.replace(/\n*── Ficha do bot ──[\s\S]*$/, "") || null, previa });
}

// ------------------------------------------------------------------ ações dos marcadores

const CAMPOS_FICHA: Record<string, string> = {
  nome: "Nome",
  empresa: "Empresa",
  segmento: "Segmento",
  cidade: "Cidade",
  instagram: "Instagram",
  precisa: "Precisa",
  plano: "Plano",
  documento: "CPF/CNPJ",
  email: "E-mail",
  orcamento: "Orçamento",
  urgencia: "Urgência",
  objecao: "Objeção",
  briefing: "Briefing",
  proximo_passo: "Próximo passo",
};

/** [[LEAD: {...}]] → ficha do card (campos do negócio + bloco nas observações). */
async function salvarLead(negocioId: string, leads: string[]) {
  const atual = await db.conversaBot.findUnique({ where: { negocioId }, select: { ficha: true } });
  let ficha: Record<string, string> = {};
  try {
    ficha = JSON.parse(atual?.ficha || "{}");
  } catch {}
  for (const l of leads) {
    try {
      const j = JSON.parse(l.replace(/^[^{]*/, "").replace(/[^}]*$/, "")) as Record<string, unknown>;
      for (const [k, v] of Object.entries(j)) {
        const s = String(v ?? "").trim();
        if (!s || s === "..." || /^(cpf ou cnpj|\.\.\.)$/i.test(s)) continue;
        // Briefing vai somando (cada resposta do briefing vem num marcador); o que já está lá não entra de novo
        if (k === "briefing" && ficha[k]?.includes(s)) continue;
        ficha[k] = k === "briefing" && ficha[k] ? `${ficha[k]} | ${s}` : s;
      }
    } catch {
      ficha.anotacao = [ficha.anotacao, l].filter(Boolean).join(" | ");
    }
  }
  const n = await db.negocio.findUnique({ where: { id: negocioId }, select: { nome: true, origem: true, categoria: true, cidade: true, instagram: true, observacoes: true } });
  if (!n) return;
  const bloco = Object.entries(ficha)
    .map(([k, v]) => `${CAMPOS_FICHA[k] ?? k}: ${v}`)
    .join("\n");
  const obs = (n.observacoes ?? "").replace(/\n*── Ficha do bot ──[\s\S]*$/, "").trim();
  await db.conversaBot.update({ where: { negocioId }, data: { ficha: JSON.stringify(ficha) } });
  await db.negocio.update({
    where: { id: negocioId },
    data: {
      observacoes: `${obs ? obs + "\n\n" : ""}── Ficha do bot ──\n${bloco}`.slice(0, 8000),
      // Card que nasceu do WhatsApp ganha o nome da empresa quando o bot descobre
      ...(n.origem === "whatsapp" && ficha.empresa ? { nome: ficha.empresa.slice(0, 200) } : {}),
      ...(!n.categoria && ficha.segmento ? { categoria: ficha.segmento.slice(0, 120) } : {}),
      ...(!n.cidade && ficha.cidade ? { cidade: ficha.cidade.slice(0, 120) } : {}),
      ...(!n.instagram && ficha.instagram ? { instagram: ficha.instagram.slice(0, 200) } : {}),
    },
  });
}

/** O motivo do CHAMAR_DONO move o card: briefing da prévia → Briefing; briefing completo ou pedido de encarte → Em produção. */
function etapaDoMotivo(motivo: string) {
  if (/^\s*briefing (para|da) pr[ée]via/i.test(motivo)) return "BRIEFING" as const;
  if (/^\s*(briefing completo|pedido de encarte)/i.test(motivo)) return "PRODUCAO" as const;
  return null;
}

async function criarLink(negocioId: string, cfg: ConfigBot, cobrar: NonNullable<ReturnType<typeof lerMarcadores>["cobrar"]>, permitidos: Set<number>): Promise<Cobranca> {
  if (!cobrar.valor || cobrar.valor < 100) return { ok: false, erro: `valor inválido (${cobrar.pedido})` };
  // O valor sai do modelo: só gera link para preço que está na tabela do roteiro (o cliente não negocia com a IA)
  if (!permitidos.has(cobrar.valor)) return { ok: false, erro: `valor fora da tabela do roteiro (${cobrar.pedido})` };
  if (soLocal(await enderecoPublico())) return { ok: false, erro: "o painel não tem endereço público (Conta e sistema), então o link não abriria para o cliente" };
  try {
    const { criarCobranca } = await import("@/lib/checkout");
    const [n, b] = await Promise.all([db.negocio.findUnique({ where: { id: negocioId }, select: { nome: true } }), db.conversaBot.findUnique({ where: { negocioId }, select: { ficha: true } })]);
    let ficha: Record<string, string> = {};
    try {
      ficha = JSON.parse(b?.ficha || "{}");
    } catch {}
    const c = await criarCobranca({
      titulo: `${cfg.nomeEmpresa || "Serviço"} · ${cobrar.titulo}`.slice(0, 200),
      valor: cobrar.valor,
      negocioId,
      nomeCliente: (ficha.nome || n?.nome || "").slice(0, 120) || null,
      email: ficha.email && /@/.test(ficha.email) ? ficha.email : null,
      agenteNome: cfg.nomeAssistente || "Bot",
    });
    return { ok: true, link: c.link };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : String(e) };
  }
}

// ------------------------------------------------------------------ envio

type Enviado = { externoId: string; eventoId: string; em: Date; texto: string; digitando: number };

/** Manda os balões um por vez, com "digitando" e pausa de gente. Confere a ordem e reenvia uma vez se sair trocado. */
async function enviarBaloes(negocioId: string, destino: string, baloes: string[], cfg: ConfigBot, donoAssumiu: () => Promise<boolean>): Promise<{ ok: boolean; motivo?: string; enviados: Enviado[] }> {
  const autor = BOT(cfg);
  const enviados: Enviado[] = [];
  const um = async (texto: string) => {
    const digitando = tempoDigitando(texto);
    for (let tentativa = 0; ; tentativa++) {
      try {
        const r = await enviarMensagem(negocioId, texto, autor, { manual: true, ignorarListaNegra: true, porIa: true, digitandoMs: digitando });
        return { externoId: r.externoId, eventoId: r.eventoId, em: r.enviadaEm, texto, digitando };
      } catch (e) {
        // Sem resposta da Evolution: pode ter saído. Não reenvia, avisa o dono.
        if (e instanceof WhatsappIndisponivel || e instanceof EnvioBloqueado || tentativa >= 1) throw e;
        await espera(3000);
      }
    }
  };
  try {
    for (const b of baloes) {
      if (await donoAssumiu()) return { ok: true, enviados };
      const e = await um(b);
      enviados.push(e);
      // O "digitando" do próximo balão já acontece na Evolution (delay); aqui só um respiro entre um e outro
      await espera(600 + Math.random() * 900);
    }
    // Ordem: o WhatsApp carimba cada mensagem; carimbo menor que o anterior = saiu trocado
    const i = enviados.findIndex((e, k) => k > 0 && e.em.getTime() < enviados[k - 1].em.getTime());
    if (i > 0) {
      const cliente = await whatsapp();
      const refazer = enviados.splice(i - 1);
      for (const e of refazer) {
        await cliente?.apagar?.(destino, e.externoId).catch(() => null);
        await db.evento.delete({ where: { id: e.eventoId } }).catch(() => null);
      }
      for (const e of refazer) {
        const n = await um(e.texto);
        enviados.push(n);
        await espera(n.digitando + 1000);
      }
    }
    return { ok: true, enviados };
  } catch (e) {
    const fim = (destino.split("@")[0] || "").slice(-4);
    const motivo =
      e instanceof WhatsappIndisponivel
        ? `Envio incerto (o WhatsApp não respondeu) no balão ${enviados.length + 1} de ${baloes.length}, conversa com final ${fim}: confira no WhatsApp se a mensagem saiu`
        : e instanceof EnvioBloqueado
          ? `Envio bloqueado: ${e.message}`
          : `Falha ao enviar o balão ${enviados.length + 1} de ${baloes.length} (conversa com final ${fim}): ${e instanceof Error ? e.message : e}`;
    return { ok: false, motivo, enviados };
  }
}

// ------------------------------------------------------------------ o turno

export async function processarConversa(conversaId: string): Promise<string> {
  const inicio = new Date();
  const conv = await db.conversaBot.findUnique({ where: { id: conversaId }, include: { negocio: { select: { id: true, nome: true, whatsapp: true, whatsappJid: true, conversaPausada: true, etapa: true, categoria: true } } } });
  if (!conv) return "sumiu";
  const n = conv.negocio;
  const cfg = await configBot();
  const fim = async (r: string, extra: Partial<{ aviso: string | null; respondidoAte: Date; responderEm: Date | null }> = {}) => {
    if (Object.keys(extra).length) await db.conversaBot.update({ where: { id: conv.id }, data: extra });
    await soltarVez(conv.id, inicio);
    return r;
  };
  try {
    if (!cfg.ligado) return fim("bot desligado");
    // Pausada: o que chegou na pausa é respondido quando ela acabar (se ninguém responder antes)
    if (conv.pausadaAte && conv.pausadaAte > new Date()) return fim("pausada", { responderEm: conv.pausadaAte });
    if (n.conversaPausada) return fim("conversa parada no painel");
    const cc = await configConversa();
    if (cc.somenteTeste && !mesmoNumero(n.whatsapp ?? n.whatsappJid?.split("@")[0], cc.numerosTeste)) return fim("modo teste: número fora da lista");

    const todos = await historicoDe(n.id);
    const corte = conv.respondidoAte?.getTime() ?? 0;
    const brutas = todos.filter((e) => e.tipo === "RESPOSTA_RECEBIDA" && e.criadoEm.getTime() > corte);
    if (!brutas.length) return fim("nada novo");
    // Mensagens velhas (bot desligado, modo teste, pausa longa) ficam como histórico: responde só o assunto das últimas 6 h
    const limite = brutas[brutas.length - 1].criadoEm.getTime() - 6 * 3_600_000;
    const pendentes = brutas.filter((e) => e.criadoEm.getTime() >= limite);
    const ultima = pendentes[pendentes.length - 1];
    // Um agente (API) ou você já respondeu depois da última mensagem: não responde por cima
    if (todos.some((e) => e.tipo === "MENSAGEM_ENVIADA" && e.agente !== "BOT" && e.criadoEm > ultima.criadoEm)) return fim("já respondida", { respondidoAte: ultima.criadoEm });
    // Tudo o que já foi dito (inclusive as respostas do próprio bot, que saem depois do corte), menos as mensagens novas
    const novas = new Set(pendentes.map((e) => e.id));
    const anteriores = todos.filter((e) => !novas.has(e.id));
    const destino = n.whatsappJid ?? `${n.whatsapp}@s.whatsapp.net`;

    // Você respondeu (celular ou painel) ou pausou o bot enquanto este turno rodava
    const donoAssumiu = async () => {
      const c = await db.conversaBot.findUnique({ where: { id: conv.id }, select: { pausadaAte: true, negocio: { select: { conversaPausada: true } } } });
      return !c || c.negocio.conversaPausada || (!!c.pausadaAte && c.pausadaAte > new Date());
    };

    // Lê e mostra "digitando" enquanto pensa (como no n8n)
    const cliente = await whatsapp();
    if (ultima.externoId) void cliente?.marcarLida?.(destino, ultima.externoId);
    void cliente?.digitando?.(destino, 25_000);

    const { mensagem, automatica } = juntarMensagens(pendentes.map(textoDe));

    // Anti-loop: respostas demais na mesma hora = outro robô do outro lado
    const desde = conv.turnosDesde && Date.now() - conv.turnosDesde.getTime() < 3_600_000 ? conv.turnosDesde : new Date();
    const turnos = desde === conv.turnosDesde ? conv.turnos + 1 : 1;
    await db.conversaBot.update({ where: { id: conv.id }, data: { turnos, turnosDesde: desde } });
    if (turnos > cfg.maxRespostasHora) {
      await pausarBot(n.id, cfg.pausaHoras, "Anti-loop: respostas demais em 1 hora");
      await avisarDono(`Conversa com final ${destino.split("@")[0].slice(-4)} passou de ${cfg.maxRespostasHora} respostas do bot em 1 hora (pode ser outro robô respondendo). O bot pausou nessa conversa por ${cfg.pausaHoras}h. Confira no WhatsApp e mande #bot para reativar.`);
      return fim("anti-loop", { respondidoAte: ultima.criadoEm });
    }

    // Texto pronto repetido ou resposta automática: não responde
    const falas = anteriores.filter((e) => e.tipo === "RESPOSTA_RECEBIDA").slice(-10).map(textoDe);
    if (automatica || mensagemRepetida(mensagem, falas)) {
      await registrarEvento({ negocioId: n.id, agente: "BOT", tipo: "NOTA", texto: "Parece resposta automática (ou texto pronto repetido): o bot não respondeu." });
      return fim("automática", { respondidoAte: ultima.criadoEm });
    }

    // Roteiro (sites ou encarte), decidido pelo começo da conversa
    let roteiro: Roteiro = conv.roteiro === "encarte" ? "encarte" : "sites";
    if (!conv.roteiro) {
      const inicioConversa = todos.slice(0, 4).map(textoDe).join(" ");
      roteiro = ROTEIRO_ENCARTE.test(`${mensagem} ${inicioConversa} ${n.categoria ?? ""}`) ? "encarte" : "sites";
      await db.conversaBot.update({ where: { id: conv.id }, data: { roteiro } });
    }

    const ficha = await fichaDo(n.id, conv.tipo);
    const nomeWhats = n.nome.startsWith("WhatsApp ") ? null : n.nome;
    const p = await pensar({ cfg, negocioId: n.id, roteiro, historico: paraIa(anteriores), mensagem, nome: nomeWhats, primeiroNome: primeiroNome(nomeWhats), ficha });
    if (p.roteiro !== roteiro) await db.conversaBot.update({ where: { id: conv.id }, data: { roteiro: p.roteiro } });

    // Chegou mensagem nova enquanto pensava: não manda; o próximo turno responde tudo junto
    const nova = await db.evento.findFirst({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA", criadoEm: { gt: ultima.criadoEm } }, select: { id: true } });
    if (nova) return fim("chegou mensagem nova");
    if (await donoAssumiu()) return fim("você assumiu a conversa");

    // Ações que precisam acontecer antes do texto (link de pagamento)
    let marcas = lerMarcadores(p.output);
    let cobranca: Cobranca = null;
    if (marcas.cobrar) {
      cobranca = await criarLink(n.id, cfg, marcas.cobrar, precosDoTexto((await promptDo(p.roteiro)).split("\n").filter((l) => !/registro\.br|dom[íi]nio/i.test(l)).join("\n")));
      marcas = lerMarcadores(p.output, cobranca);
    }

    const { vicios } = await viciosAtivos();
    const enviadosAntes = todos.filter((e) => e.tipo === "MENSAGEM_ENVIADA").map((e) => e.texto).join(" ");
    const baloes = passarListaNegra(
      separarBaloes({ output: p.output, cobranca, prompt: await promptDo(p.roteiro), ficha: ficha ?? "", enviados: enviadosAntes, mensagemLead: mensagem }),
      vicios,
    );

    let envio: Awaited<ReturnType<typeof enviarBaloes>> = { ok: true, enviados: [] };
    if (baloes.length) {
      // Pausa natural antes de começar a digitar
      await espera((1.5 + Math.random() * 2.5) * 1000);
      const outra = await db.evento.findFirst({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA", criadoEm: { gt: ultima.criadoEm } }, select: { id: true } });
      if (outra) return fim("chegou mensagem nova");
      if (await donoAssumiu()) return fim("você assumiu a conversa");
      envio = await enviarBaloes(n.id, destino, baloes, cfg, donoAssumiu);
    }
    // Assumiu no meio do envio: o status e a pausa que você deixou ficam como estão
    const assumiu = await donoAssumiu();
    await db.conversaBot.update({
      where: { id: conv.id },
      data: {
        respondidoAte: ultima.criadoEm,
        ...(envio.enviados.length ? { ultimaBotEm: new Date() } : {}),
        // Respondeu de novo: a pausa (dono/pessoal) já venceu e a conversa encerrada foi reaberta pelo cliente
        ...(assumiu ? {} : { followups: 0, status: conv.status === "encerrado" && marcas.encerrar ? "encerrado" : "ativo" }),
        aviso: envio.ok ? (p.notas.length ? p.notas.join(" ") : null) : envio.motivo,
      },
    });
    if (!envio.ok) {
      await registrarEvento({ negocioId: n.id, agente: "BOT", tipo: "NOTA", texto: envio.motivo! });
      await avisarDono(envio.motivo!);
    }
    // O que o revisor mudou (fica no histórico do card; o bot não lê notas)
    if (p.revisao && envio.enviados.length) {
      await registrarEvento({ negocioId: n.id, agente: "BOT", tipo: "NOTA", texto: `Revisor mudou a resposta\n\nAntes:\n${p.revisao.antes}\n\nDepois:\n${p.revisao.depois}` });
    }

    // Ações dos marcadores
    if (marcas.leads.length) await salvarLead(n.id, marcas.leads);
    if (cobranca?.ok) await avancarEtapa(n.id, "NEGOCIANDO", BOT(cfg));
    const prev = await linkPrevia(n.id);
    if (prev && envio.enviados.some((e) => e.texto.includes(prev.replace(/\/+$/, "")))) {
      await avancarEtapa(n.id, "PREVIA_ENVIADA", BOT(cfg));
      await db.previa.updateMany({ where: { negocioId: n.id, status: "RASCUNHO" }, data: { status: "ENVIADA" } });
    }
    if (marcas.ignorar) {
      await pausarBot(n.id, 24 * 30, "Conversa pessoal: o bot não responde por 30 dias", "pessoal");
      await moverEtapa(n.id, "DESCARTADO", BOT(cfg)).catch(() => null);
      await registrarEvento({ negocioId: n.id, agente: "BOT", tipo: "NOTA", texto: "Conversa pessoal: o bot fica calado por 30 dias nesta conversa." });
    }
    if (marcas.encerrar) {
      await db.conversaBot.update({ where: { id: conv.id }, data: { status: "encerrado", semFollowup: true } });
      await registrarEvento({ negocioId: n.id, agente: "BOT", tipo: "NOTA", texto: "Conversa encerrada pelo bot (sem retomadas)." });
    }
    if (marcas.chamar) {
      await pausarBot(n.id, cfg.pausaHoras, `Chamou você: ${marcas.motivo.split("|")[0].trim()}`);
      await registrarEvento({ negocioId: n.id, agente: "BOT", tipo: "NOTA", texto: `Chamou você: ${marcas.motivo}` });
      const etapa = etapaDoMotivo(marcas.motivo);
      // Em produção conta como venda: só vai para lá quem já pagou (antes disso o card fica onde está)
      const atual = etapa === "PRODUCAO" ? (await db.negocio.findUnique({ where: { id: n.id }, select: { etapa: true } }))?.etapa : null;
      if (etapa === "BRIEFING" || (etapa === "PRODUCAO" && atual === "FECHADO")) await avancarEtapa(n.id, etapa, BOT(cfg));
      await avisoAtendimento(n.id, marcas.motivo, mensagem);
    }
    return fim(`respondeu com ${envio.enviados.length} balão(ões)`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[bot] turno falhou:", msg);
    await registrarEvento({ negocioId: n.id, agente: "BOT", tipo: "NOTA", texto: `O bot não conseguiu responder: ${msg}` }).catch(() => null);
    await avisarDono(`O bot não conseguiu responder a conversa com final ${(n.whatsapp ?? "").slice(-4)} (${n.nome}): ${msg}. Responda você.`).catch(() => null);
    // Não tenta de novo em laço: marca como respondido e deixa o aviso no card
    const ult = await db.evento.findFirst({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA" }, orderBy: { criadoEm: "desc" }, select: { criadoEm: true } });
    return fim(`erro: ${msg}`, { aviso: `Falhou: ${msg}`, ...(ult ? { respondidoAte: ult.criadoEm } : {}) });
  }
}
