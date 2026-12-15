import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { naoSaiu, receberSite } from "@/lib/sites/montador";

export const dynamic = "force-dynamic";

const entrega = z.union([z.object({ resposta: z.string().max(600_000), modelo: z.string().trim().max(80) }), z.object({ falhou: z.enum(["espera", "erro"]), motivo: z.string().trim().max(400) })]);

/** Programa do computador: entrega a página que a IA escreveu, ou conta por que não saiu. */
export const POST = rota<{ trabalho: string }>(
  async (req, _quem, { trabalho }) => {
    const d = await corpo(req, entrega);
    if ("resposta" in d) return ok(await receberSite(trabalho, d.resposta, d.modelo));
    await naoSaiu(trabalho, d.falhou, d.motivo);
    return ok({ aceito: true });
  },
  { escopo: "montador" },
);
