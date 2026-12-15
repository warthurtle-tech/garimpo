import "server-only";

import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { IDS_IA, nomeIa, parada, SITES_PADRAO, type ConfigSites, type EstadoIa, type IdIa, type Montador } from "@/lib/sites/assinaturas";
import { entregarSite, prepararSite, SISTEMA, type DadosSite } from "@/lib/sites/gerar";

/**
 * Lado do Garimpo na montagem pelas assinaturas. O montador (servicos/montador)
 * roda no computador do dono, ao lado do T3 Code: de poucos em poucos segundos ele
 * conta como estão as IAs e pede trabalho. Aqui se decide qual IA faz qual site.
 */

type Visto = { visto: string; id: string; computador: string; aviso: string | null; ias: EstadoIa[]; /** Último site dado a cada IA: quem está há mais tempo sem fazer é a próxima. */ ultimas: Partial<Record<IdIa, string>> };

const SUMIU_MS = 90_000;

async function ler<T>(chave: string): Promise<Partial<T>> {
  try {
    return JSON.parse((await db.config.findUnique({ where: { chave } }))?.valor ?? "{}") as Partial<T>;
  } catch {
    return {};
  }
}
const gravar = (chave: string, v: unknown) => db.config.upsert({ where: { chave }, update: { valor: JSON.stringify(v) }, create: { chave, valor: JSON.stringify(v) } });

export async function configSites(): Promise<ConfigSites> {
  const c = { ...SITES_PADRAO, ...(await ler<ConfigSites>("sites")) };
  // A ordem sempre tem as três, mesmo se o que foi salvo for de uma versão antiga.
  return { ...c, ordem: [...new Set([...c.ordem.filter((i) => IDS_IA.includes(i)), ...IDS_IA])] };
}
export async function salvarSites(c: Partial<ConfigSites>) {
  await gravar("sites", { ...(await configSites()), ...c });
}

export async function lerMontador(): Promise<Montador> {
  const v = await ler<Visto>("montador");
  return { ligado: !!v.visto && Date.now() - new Date(v.visto).getTime() < SUMIU_MS, visto: v.visto ?? null, computador: v.computador ?? null, aviso: v.aviso ?? null, ias: v.ias ?? [] };
}

/** Montador fechado no meio de um site: o pedido volta para a fila e sai quando ele for aberto de novo. */
export async function soltarParados() {
  if ((await lerMontador()).ligado) return;
  await db.briefing.updateMany({ where: { siteStatus: "gerando", siteQuem: { in: IDS_IA } }, data: { siteStatus: "na_fila" } });
}

const REGRAS = `Esta é uma tarefa de escrita: você vai devolver uma página HTML como texto da resposta.
Não rode comandos, não crie nem altere arquivos, não use a internet, não chame outras ferramentas nem agentes. A única ferramenta permitida é abrir, para olhar, os arquivos de imagem listados em IMAGENS.
Não faça perguntas: com o que faltar, siga as regras abaixo. A resposta final deve ter a página inteira, do começo ao fim, e nada antes ou depois.`;

export type Trabalho = { trabalho: string; negocio: string; ia: IdIa; modelo: string; texto: string; imagens: { nome: string; base64: string }[] };
export class MontadorOcupado extends Error {}

const tentou = (b: { siteTentou: string }) => b.siteTentou.split(",").filter(Boolean);

/** O montador conta como estão as IAs e leva, se houver, um site para fazer. */
export async function pegarTrabalho(p: { id: string; computador: string; aviso: string | null; ias: EstadoIa[]; fazendo: string[] }): Promise<Trabalho | null> {
  const antes = await ler<Visto>("montador");
  if (antes.id && antes.id !== p.id && antes.visto && Date.now() - new Date(antes.visto).getTime() < 45_000) throw new MontadorOcupado(`O montador já está aberto em ${antes.computador}. Feche um dos dois.`);
  const ultimas = { ...antes.ultimas };
  const salvar = () => gravar("montador", { visto: new Date().toISOString(), id: p.id, computador: p.computador, aviso: p.aviso, ias: p.ias, ultimas } satisfies Visto);
  await salvar();

  // O que ele diz que está fazendo continua com ele; o que ficou para trás (foi fechado no meio) volta para a fila.
  await db.briefing.updateMany({ where: { siteStatus: "na_fila", siteTrabalho: { in: p.fazendo } }, data: { siteStatus: "gerando" } });
  await db.briefing.updateMany({ where: { siteStatus: "gerando", siteQuem: { in: IDS_IA }, siteTrabalho: { notIn: p.fazendo } }, data: { siteStatus: "na_fila" } });

  const cfg = await configSites();
  const estado = new Map(p.ias.map((e) => [e.id, e]));
  const fazendo = await db.briefing.groupBy({ by: ["siteQuem"], where: { siteStatus: "gerando", siteQuem: { in: IDS_IA } }, _count: true });
  const livre = (ia: IdIa) => (fazendo.find((x) => x.siteQuem === ia)?._count ?? 0) < (cfg.divisao === "ordem" ? 2 : 1);

  const fila = await db.briefing.findMany({ where: { siteStatus: "na_fila", siteIa: { not: "api" } }, orderBy: { siteEm: "asc" }, take: 100, select: { id: true, negocioId: true, siteIa: true, siteTentou: true, negocio: { select: { nome: true } } } });
  for (const b of fila) {
    let ia: IdIa | undefined;
    if (b.siteIa) {
      // Escolhida à mão: a reserva do dono não conta, só o limite de verdade.
      const pedida = b.siteIa as IdIa;
      if (livre(pedida) && !parada(estado.get(pedida), 0)) ia = pedida;
    } else {
      const podem = cfg.ordem.filter((i) => cfg.ligadas.includes(i) && !tentou(b).includes(i) && !parada(estado.get(i), cfg.reserva));
      ia = cfg.divisao === "ordem" ? podem.slice(0, 1).find(livre) : podem.filter(livre).sort((x, y) => (ultimas[x] ?? "").localeCompare(ultimas[y] ?? ""))[0];
    }
    if (!ia) continue;

    const trabalho = randomUUID();
    const r = await db.briefing.updateMany({ where: { id: b.id, siteStatus: "na_fila" }, data: { siteStatus: "gerando", siteQuem: ia, siteTrabalho: trabalho, siteEm: new Date() } });
    if (!r.count) continue;
    try {
      const { pedido, dados, imagens } = await prepararSite(b.negocioId, { pasta: trabalho });
      await db.briefing.update({ where: { id: b.id }, data: { siteDados: JSON.stringify(dados) } });
      ultimas[ia] = new Date().toISOString();
      await salvar();
      const escolhido = cfg.modelos[ia];
      const e = estado.get(ia)!;
      return { trabalho, negocio: b.negocio.nome, ia, modelo: escolhido && e.modelos.some((m) => m.id === escolhido) ? escolhido : e.modelo, texto: `${REGRAS}\n\n${SISTEMA}\n\n${pedido}`, imagens: imagens.map((i) => ({ nome: `${i.nome}.jpg`, base64: i.base64 })) };
    } catch (e) {
      const m = (e instanceof Error ? e.message : String(e)).slice(0, 400);
      console.error("[montador]", m);
      await db.briefing.updateMany({ where: { id: b.id, siteTrabalho: trabalho }, data: { siteStatus: "erro", siteErro: m } });
    }
  }
  return null;
}

const doTrabalho = (trabalho: string) => db.briefing.findFirst({ where: { siteTrabalho: trabalho, siteStatus: { in: ["gerando", "na_fila"] } } });

/** A página chegou. false = o pedido não existe mais (foi refeito ou cancelado). */
export async function receberSite(trabalho: string, resposta: string, modelo: string): Promise<{ aceito: boolean; motivo?: string }> {
  const b = await doTrabalho(trabalho);
  if (!b?.siteDados || !b.siteQuem) return { aceito: false, motivo: "Este pedido não está mais esperando resposta." };
  try {
    const r = await entregarSite(b.negocioId, resposta, JSON.parse(b.siteDados) as DadosSite, modelo || nomeIa(b.siteQuem)!, { agente: "VOCE", agenteNome: b.sitePor });
    if (r) {
      await db.briefing.updateMany({ where: { id: b.id, siteTrabalho: trabalho }, data: { siteStatus: "pronto", siteEm: new Date(), siteErro: null, siteTrabalho: null, siteDados: null } });
      return { aceito: true };
    }
  } catch (e) {
    console.error("[montador]", e);
    await naoSaiu(trabalho, "erro", `O ${nomeIa(b.siteQuem)} entregou, mas não consegui guardar a página: ${e instanceof Error ? e.message : String(e)}`);
    return { aceito: false, motivo: "Não consegui guardar a página." };
  }
  const motivo = `O ${nomeIa(b.siteQuem)} não entregou a página inteira.`;
  await naoSaiu(trabalho, "erro", motivo);
  return { aceito: false, motivo };
}

/** Não deu com esta IA. espera (limite cheio, T3 Code fechado): volta para a fila. erro: passa para a próxima ligada, se o pedido não era de uma só. */
export async function naoSaiu(trabalho: string, tipo: "espera" | "erro", motivo: string) {
  const b = await doTrabalho(trabalho);
  if (!b) return;
  const ja = tipo === "espera" ? tentou(b) : [...new Set([...tentou(b), b.siteQuem!])];
  const [cfg, m] = await Promise.all([configSites(), lerMontador()]);
  // Só conta quem pode assumir agora: esperar dias por uma IA no limite pareceria travado.
  const outra = !b.siteIa && cfg.ligadas.some((i) => !ja.includes(i) && !parada(m.ias.find((e) => e.id === i), cfg.reserva));
  await db.briefing.updateMany({
    where: { id: b.id, siteTrabalho: trabalho },
    data: { siteTentou: ja.join(","), siteTrabalho: null, siteDados: null, ...(tipo === "espera" || outra ? { siteStatus: "na_fila" } : { siteStatus: "erro", siteEm: new Date(), siteErro: motivo.slice(0, 400) }) },
  });
}

/** Tira da fila o que ainda não começou. */
export async function tirarDaFila(negocioId?: string) {
  return (await db.briefing.updateMany({ where: { siteStatus: "na_fila", ...(negocioId ? { negocioId } : {}) }, data: { siteStatus: "", siteTrabalho: null, siteDados: null, siteTentou: "" } })).count;
}

/** O que o card e a Esteira precisam saber antes de pedir um site. */
export type SituacaoSites = { por: ConfigSites["por"]; /** Tem quem monte neste momento: API, ou montador aberto com o T3 Code no ar. */ ligado: boolean; pode: boolean; aviso: string | null; ias: { id: IdIa; nome: string; /** Fora da divisão agora. */ parada: string | null; /** Nem escolhida à mão: limite cheio ou desconectada. */ travada: string | null }[] };

export async function situacaoSites(temIaComChave: boolean): Promise<SituacaoSites> {
  const [cfg, m] = await Promise.all([configSites(), lerMontador()]);
  if (cfg.por === "api") return { por: "api", ligado: temIaComChave, pode: temIaComChave, aviso: temIaComChave ? null : "Para gerar o site, ligue uma IA em Conexões → IA.", ias: [] };
  const ias = cfg.ordem
    .filter((i) => cfg.ligadas.includes(i))
    .map((id) => {
      const e = m.ias.find((x) => x.id === id);
      return { id, nome: nomeIa(id)!, parada: parada(e, cfg.reserva), travada: parada(e, 0) };
    });
  const aviso = !ias.length
    ? "Nenhuma assinatura ligada para montar sites. Ligue em Conexões → IA."
    : !m.visto
      ? "Falta ligar o montador no computador. O passo a passo está em Conexões → IA."
      : !m.ligado
        ? "O montador está fechado. O site entra na fila e sai quando você abrir o montador no computador."
        : (m.aviso ?? (ias.every((i) => i.parada) ? `As IAs ligadas estão paradas agora, e o site vai esperar na fila. ${ias.map((i) => `${i.nome}: ${i.parada}`).join(" ")}` : null));
  return { por: "assinaturas", ligado: m.ligado && !m.aviso, pode: ias.length > 0 && !!m.visto, aviso, ias };
}
