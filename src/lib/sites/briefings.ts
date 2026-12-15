import "server-only";

import { sugestaoBriefing } from "@/lib/briefing";
import { db } from "@/lib/db";

/** O briefing do lead; se ainda não existe, nasce pré-preenchido com o que se sabe dele. */
export async function garantirBriefing(negocioId: string, extra: { horario?: string | null } = {}) {
  const ja = await db.briefing.findUnique({ where: { negocioId } });
  if (ja) return ja;
  const n = await db.negocio.findUnique({ where: { id: negocioId }, select: { placeId: true, categoria: true, cidade: true, nota: true, avaliacoes: true, bot: { select: { ficha: true } } } });
  if (!n) throw new Error("Negócio não encontrado.");
  return db.briefing.upsert({ where: { negocioId }, update: {}, create: { negocioId, ...sugestaoBriefing({ ...n, horario: extra.horario, fichaBot: n.bot?.ficha }) } });
}
