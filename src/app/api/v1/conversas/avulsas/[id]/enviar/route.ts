import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { enviarAvulsa } from "@/lib/conversa";

export const maxDuration = 120;

/** Responde numa conversa fora da esteira (lista negra e modo teste valem). */
export const POST = rota<{ id: string }>(async (req, _q, { id }) => {
  const d = await corpo(req, z.object({ texto: z.string().trim().min(1).max(4000), audio: z.boolean().optional() }));
  return ok({ enviada: await enviarAvulsa(id, d.texto, { emAudio: d.audio }) });
});
