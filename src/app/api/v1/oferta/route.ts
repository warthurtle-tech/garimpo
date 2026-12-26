import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { configOferta, salvarOferta } from "@/lib/config";
import { TIPOS_OFERTA, type TipoOferta } from "@/lib/oferta";

export const dynamic = "force-dynamic";

export const GET = rota(async () => ok({ oferta: await configOferta(), tipos: TIPOS_OFERTA.map((t) => ({ id: t.id, nome: t.nome })) }));

export const PUT = rota(async (req) => {
  const d = await corpo(
    req,
    z.object({
      tipo: z.enum(TIPOS_OFERTA.map((t) => t.id) as [TipoOferta, ...TipoOferta[]]).optional(),
      descricao: z.string().trim().max(1200).optional(),
      publico: z.string().trim().max(400).optional(),
    }),
  );
  await salvarOferta({ ...(await configOferta()), ...d });
  return ok({ oferta: await configOferta() });
});
