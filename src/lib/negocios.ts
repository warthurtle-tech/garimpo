import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { NOME_ETAPA, NOME_MOTIVO, ordemEtapa, type Etapa, type Motivo } from "@/lib/etapas";
import { garantirBriefing } from "@/lib/sites/briefings";
import { temSiteProprio } from "@/lib/site";
import { normalizarNumero, variantes } from "@/lib/telefone";
import { semAcento } from "@/lib/texto";

type Cliente = Prisma.TransactionClient | typeof db;

export type Autor = { agente: string; agenteNome?: string | null };

export async function registrarEvento(
  e: {
    negocioId: string;
    tipo: string;
    texto: string;
    externoId?: string | null;
    porAgente?: boolean;
    automatica?: boolean;
    criadoEm?: Date;
    midia?: string | null;
    midiaArquivo?: string | null;
    transcricao?: string | null;
    porIa?: boolean;
    tokens?: number | null;
    lidaEm?: Date | null;
  } & Autor,
  c: Cliente = db,
) {
  return c.evento.create({
    data: {
      negocioId: e.negocioId,
      agente: e.agente,
      agenteNome: e.agenteNome ?? null,
      tipo: e.tipo,
      texto: e.texto.slice(0, 4000),
      externoId: e.externoId ?? null,
      porAgente: e.porAgente ?? false,
      automatica: e.automatica ?? false,
      midia: e.midia ?? null,
      midiaArquivo: e.midiaArquivo ?? null,
      transcricao: e.transcricao?.slice(0, 8000) ?? null,
      porIa: e.porIa ?? false,
      tokens: e.tokens ?? null,
      lidaEm: e.lidaEm ?? null,
      gravadoEm: new Date(),
      ...(e.criadoEm ? { criadoEm: e.criadoEm } : {}),
    },
  });
}

const VENDIDAS = ["FECHADO", "PRODUCAO", "ENTREGUE"];

/** Vendas do período. Quem fechou antes de existir `fechadoEm` conta pela data da etapa. */
export const vendidosEm = (periodo: Prisma.DateTimeNullableFilter<"Negocio">): Prisma.NegocioWhereInput => ({ etapa: { in: VENDIDAS }, OR: [{ fechadoEm: periodo }, { fechadoEm: null, etapaEm: periodo }] });

async function aplicar(c: Cliente, id: string, de: string, para: Etapa, autor: Autor, extra: Prisma.NegocioUpdateInput = {}, motivo?: Motivo | null) {
  const motivoDescarte = para === "DESCARTADO" ? (motivo ?? "outro") : null;
  await c.negocio.update({ where: { id }, data: { etapa: para, etapaEm: new Date(), motivoDescarte, ...(VENDIDAS.includes(para) && !VENDIDAS.includes(de) ? { fechadoEm: new Date() } : {}), ...extra } });
  await registrarEvento(
    { negocioId: id, ...autor, tipo: "ETAPA_MUDOU", texto: `${NOME_ETAPA[de as Etapa] ?? de} → ${NOME_ETAPA[para]}${motivoDescarte ? ` (${NOME_MOTIVO[motivoDescarte as Motivo]})` : ""}` },
    c,
  );
}

/** Avança sozinho (prévia, contato, resposta); nunca volta. Descartado só volta quando responde. */
export async function avancarEtapa(id: string, para: Etapa, autor: Autor, c: Cliente = db): Promise<boolean> {
  const n = await c.negocio.findUnique({ where: { id }, select: { etapa: true } });
  if (!n) return false;
  const voltou = n.etapa === "DESCARTADO" && para === "RESPONDEU";
  if (!voltou && (para === "DESCARTADO" || ordemEtapa(para) <= ordemEtapa(n.etapa))) return false;
  await aplicar(c, id, n.etapa, para, autor);
  return true;
}

/** Não dá para mover agora, com o motivo pronto para a tela. */
export class EtapaTravada extends Error {}

/**
 * Mover à mão (arrastar na esteira, API): vai para qualquer etapa. Só "Prévia pronta"
 * trava enquanto a única prévia for um site esperando aprovação, porque de lá o bot chama o lead.
 */
export async function moverEtapa(id: string, para: Etapa, autor: Autor, opcoes: { valorFechado?: number | null; motivo?: Motivo | null } = {}, c: Cliente = db) {
  const n = await c.negocio.findUnique({ where: { id }, select: { etapa: true, contatadoEm: true } });
  if (!n) return false;
  if (n.etapa === para && para !== "FECHADO") return false;
  if (para === "PREVIA_PRONTA") {
    const previas = await c.previa.findMany({ where: { negocioId: id, status: { not: "DESCARTADA" } }, select: { aConferir: true } });
    if (previas.length && previas.every((p) => p.aConferir)) throw new EtapaTravada("O site deste lead espera aprovação. Confira e clique em Aprovar.");
  }
  const extra: Prisma.NegocioUpdateInput = {};
  if (para === "FECHADO" && opcoes.valorFechado !== undefined) extra.valorFechado = opcoes.valorFechado;
  if (para !== "DESCARTADO" && ordemEtapa(para) >= ordemEtapa("CONTATADO") && !n.contatadoEm) extra.contatadoEm = new Date();
  await aplicar(c, id, n.etapa, para, autor, extra, opcoes.motivo);
  return true;
}

/** Ids de quem bate com a busca (nome, cidade ou ramo), sem ligar para acento nem maiúscula: o banco não sabe comparar assim. */
export async function idsDaBusca(q: string, limite: number, where: Prisma.NegocioWhereInput = {}) {
  const procura = semAcento(q.trim());
  const todos = await db.negocio.findMany({ where, orderBy: { etapaEm: "desc" }, select: { id: true, nome: true, cidade: true, categoria: true } });
  return todos.filter((n) => [n.nome, n.cidade, n.categoria].some((t) => t && semAcento(t).includes(procura))).slice(0, limite).map((n) => n.id);
}

export type NovoNegocio = {
  nome: string;
  whatsapp?: string | null;
  telefone?: string | null;
  cidade?: string | null;
  categoria?: string | null;
  endereco?: string | null;
  site?: string | null;
  instagram?: string | null;
  nota?: number | null;
  avaliacoes?: number | null;
  linkMaps?: string | null;
  placeId?: string | null;
  foto?: string | null;
  observacoes?: string | null;
  origem?: string;
  /** Só entra no briefing do site. */
  horario?: string | null;
};

/**
 * Cria o negócio, ou devolve o que já existe com o mesmo placeId ou WhatsApp
 * (nunca prospecta o mesmo duas vezes).
 */
export async function criarNegocio(dados: NovoNegocio, autor: Autor): Promise<{ negocio: { id: string; nome: string; etapa: string }; novo: boolean }> {
  const whatsapp = normalizarNumero(dados.whatsapp ?? null) ?? (dados.whatsapp ? null : normalizarNumero(dados.telefone ?? null));
  const ou: Prisma.NegocioWhereInput[] = [];
  if (dados.placeId) ou.push({ placeId: dados.placeId });
  const vs = variantes(whatsapp);
  if (vs.length) ou.push({ whatsapp: { in: vs } });
  if (ou.length) {
    const existe = await db.negocio.findFirst({ where: { OR: ou }, select: { id: true, nome: true, etapa: true } });
    if (existe) return { negocio: existe, novo: false };
  }
  const n = await db.negocio.create({
    data: {
      nome: dados.nome.trim().slice(0, 200),
      whatsapp,
      telefone: dados.telefone ?? null,
      cidade: dados.cidade ?? null,
      categoria: dados.categoria ?? null,
      endereco: dados.endereco ?? null,
      site: dados.site ?? null,
      instagram: dados.instagram ?? null,
      nota: dados.nota ?? null,
      avaliacoes: dados.avaliacoes ?? null,
      linkMaps: dados.linkMaps ?? null,
      placeId: dados.placeId ?? null,
      foto: dados.foto ?? null,
      observacoes: dados.observacoes ?? null,
      origem: dados.origem ?? "manual",
      etapaEm: new Date(),
    },
    select: { id: true, nome: true, etapa: true },
  });
  await registrarEvento({ negocioId: n.id, ...autor, tipo: "NEGOCIO_CRIADO", texto: `Entrou na esteira${dados.cidade ? ` (${dados.cidade})` : ""}` });
  // Lead do Rastro sem site próprio já nasce com o briefing do site pré-preenchido.
  if (dados.origem === "rastro" && !temSiteProprio(dados.site)) {
    await garantirBriefing(n.id, { horario: dados.horario }).catch((e) => console.error("[briefing]", e instanceof Error ? e.message : e));
  }
  return { negocio: n, novo: true };
}

const DIA = 86_400_000;

/** Funil: últimos 7 dias contra os 7 anteriores. */
export async function numerosDaSemana(agora = new Date()) {
  const janela = async (desde: Date, ate: Date) => {
    const periodo = { gte: desde, lt: ate };
    const distintos = async (where: Prisma.EventoWhereInput) =>
      (await db.evento.findMany({ where: { ...where, criadoEm: periodo }, distinct: ["negocioId"], select: { negocioId: true } })).length;
    const [encontrados, previas, contatados, responderam, fechados] = await Promise.all([
      db.negocio.count({ where: { criadoEm: periodo } }),
      distintos({ tipo: "PREVIA_GERADA" }),
      distintos({ tipo: "MENSAGEM_ENVIADA" }),
      distintos({ tipo: "RESPOSTA_RECEBIDA", automatica: false }),
      db.negocio.aggregate({ where: vendidosEm(periodo), _sum: { valorFechado: true }, _count: { _all: true } }),
    ]);
    return { encontrados, previas, contatados, responderam, receita: fechados._sum.valorFechado ?? 0, fechados: fechados._count._all };
  };
  const [a, b] = await Promise.all([janela(new Date(agora.getTime() - 7 * DIA), agora), janela(new Date(agora.getTime() - 14 * DIA), new Date(agora.getTime() - 7 * DIA))]);
  return { atual: a, anterior: b };
}
