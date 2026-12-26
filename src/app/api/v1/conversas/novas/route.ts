import { ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { urlMidia } from "@/lib/midia";

export const dynamic = "force-dynamic";

/** Respostas que chegaram desde `desde`. Para o agente saber a quem responder. */
export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const pedido = new Date(u.get("desde") ?? Date.now() - 86_400_000);
  const desde = Number.isFinite(pedido.getTime()) ? pedido : new Date(0);
  const eventos = await db.evento.findMany({
    where: { tipo: "RESPOSTA_RECEBIDA", OR: [{ gravadoEm: { gt: desde } }, { gravadoEm: null, criadoEm: { gt: desde } }], ...(u.get("automaticas") === "1" ? {} : { automatica: false }) },
    // As de antes da coluna gravadoEm vêm primeiro: são todas mais antigas
    orderBy: [{ gravadoEm: { sort: "asc", nulls: "first" } }, { criadoEm: "asc" }],
    take: 200,
    include: { negocio: { select: { id: true, nome: true, etapa: true, conversaPausada: true } } },
  });
  const ultimo = eventos.at(-1);
  return ok({ respostas: eventos.map((e) => ({ id: e.id, negocio: e.negocio, texto: e.texto, em: e.criadoEm, automatica: e.automatica, midia: e.midia, transcricao: e.transcricao, midiaUrl: urlMidia(e.midiaArquivo) })), ate: ultimo?.gravadoEm ?? ultimo?.criadoEm ?? desde });
});
