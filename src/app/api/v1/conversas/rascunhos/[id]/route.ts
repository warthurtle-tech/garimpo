import { z } from "zod";

import { autorDe, corpo, erro, ok, rota } from "@/lib/api";
import { EnvioBloqueado, enviarRascunho } from "@/lib/conversa";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Aprova (envia, com texto editado ou não) ou descarta um rascunho da IA. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ acao: z.enum(["enviar", "descartar"]), texto: z.string().trim().min(1).max(4000).optional(), audio: z.boolean().optional() }));
  const sumiu = () => erro(404, "nao_encontrado", "Rascunho não existe.");
  if (d.acao === "descartar") return (await db.evento.deleteMany({ where: { id, tipo: "RASCUNHO_IA" } })).count ? ok({ descartado: true }) : sumiu();
  try {
    const env = await enviarRascunho(id, d.texto, autorDe(quem), { manual: quem.tipo === "painel", emAudio: d.audio });
    return env ? ok({ enviada: env }) : sumiu();
  } catch (e) {
    if (e instanceof EnvioBloqueado) return erro(409, e.motivo, e.message, e.extra);
    throw e;
  }
});
