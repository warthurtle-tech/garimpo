import { z } from "zod";

import { autorDe, corpo, ok, rota } from "@/lib/api";
import { enviarMensagem } from "@/lib/conversa";

export const maxDuration = 90;

export const POST = rota(async (req, quem) => {
  const d = await corpo(req, z.object({ negocioId: z.string().min(1), texto: z.string().trim().min(1).max(4000) }));
  return ok({ enviada: await enviarMensagem(d.negocioId, d.texto, autorDe(quem), { manual: quem.tipo === "painel" }) });
});
