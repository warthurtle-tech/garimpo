import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { IDS_IA, IDS_RACIOCINIO } from "@/lib/sites/assinaturas";
import { MontadorOcupado, pegarTrabalho } from "@/lib/sites/montador";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const texto = (n: number) => z.string().trim().max(n);
const pedido = z.object({
  id: texto(60).min(8),
  computador: texto(80).min(1),
  aviso: texto(400).nullable(),
  fazendo: z.array(z.string().uuid()).max(20),
  ias: z
    .array(
      z.object({
        id: z.enum(IDS_IA),
        pronta: z.boolean(),
        motivo: texto(300).nullable(),
        plano: texto(80).nullable(),
        limites: z.array(z.object({ nome: texto(60), usado: z.number().min(0).max(100), volta: z.string().datetime({ offset: true }).nullable() })).max(8),
        modelo: texto(80),
        modelos: z.array(z.object({ id: texto(80), nome: texto(80), raciocinio: z.object({ niveis: z.array(z.enum(IDS_RACIOCINIO)).min(1), padrao: z.enum(IDS_RACIOCINIO) }).optional() })).max(30),
      }),
    )
    .max(3),
});

/** Programa do computador: conta como estão as IAs e leva o próximo site da fila. */
export const POST = rota(
  async (req) => {
    const p = await corpo(req, pedido);
    try {
      return ok({ trabalho: await pegarTrabalho(p) });
    } catch (e) {
      if (e instanceof MontadorOcupado) throw new ErroApi(409, "montador_ocupado", e.message);
      throw e;
    }
  },
  { escopo: "montador" },
);
