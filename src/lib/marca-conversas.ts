import "server-only";

import { db } from "@/lib/db";

/**
 * Resumo curtinho do que a tela de Conversas mostra. Quem está com ela aberta
 * pergunta só por ele, de poucos em poucos segundos, e refaz a tela quando muda.
 */
export async function marcaConversas() {
  const [ultimo, eventos, avulsas] = await Promise.all([db.evento.findFirst({ orderBy: { criadoEm: "desc" }, select: { id: true } }), db.evento.count(), db.mensagemAvulsa.count()]);
  return [ultimo?.id ?? "", eventos, avulsas].join(".");
}
