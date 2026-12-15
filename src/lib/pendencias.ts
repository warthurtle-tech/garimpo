import { configBot } from "./bot/config";
import { db } from "./db";

export type Esperando = { negocioId: string; nome: string; em: Date; texto: string; rascunho: boolean };

/** Tempo para o bot responder sozinho antes de a conversa virar assunto seu. */
const FOLGA_BOT = 10 * 60_000;

/**
 * Conversas em que a última palavra foi do cliente e ninguém viu ainda, mais as
 * que têm uma sugestão da IA esperando você. Se o bot já vai responder, não conta.
 */
export async function conversasEsperando(agora = new Date()): Promise<Esperando[]> {
  const vivo = { negocio: { etapa: { not: "DESCARTADO" }, conversaPausada: false } };
  const [novas, rascunhos, bot] = await Promise.all([
    db.evento.findMany({ where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null, automatica: false, ...vivo }, select: { negocioId: true }, distinct: ["negocioId"], take: 300 }),
    db.evento.findMany({ where: { tipo: "RASCUNHO_IA", ...vivo }, select: { negocioId: true }, distinct: ["negocioId"], take: 300 }),
    configBot(),
  ]);
  const comRascunho = new Set(rascunhos.map((r) => r.negocioId));
  const ids = [...new Set([...novas.map((n) => n.negocioId), ...comRascunho])];
  if (!ids.length) return [];
  const ultimas = await db.evento.findMany({
    where: { negocioId: { in: ids }, tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } },
    orderBy: { criadoEm: "desc" },
    distinct: ["negocioId"],
    select: { negocioId: true, tipo: true, texto: true, midia: true, transcricao: true, criadoEm: true, negocio: { select: { nome: true, bot: { select: { responderEm: true } } } } },
  });
  return ultimas
    .filter((u) => {
      if (comRascunho.has(u.negocioId)) return true;
      if (u.tipo !== "RESPOSTA_RECEBIDA") return false;
      const vez = u.negocio.bot?.responderEm;
      return !(bot.ligado && vez && vez.getTime() > agora.getTime() - FOLGA_BOT);
    })
    .map((u) => ({
      negocioId: u.negocioId,
      nome: u.negocio.nome,
      em: u.criadoEm,
      texto: u.midia === "audio" ? (u.transcricao ?? "Mensagem de voz") : u.texto,
      rascunho: comRascunho.has(u.negocioId),
    }))
    .sort((a, b) => +a.em - +b.em);
}
