import "server-only";

import { lerPrecos } from "@/lib/custos";
import { db } from "@/lib/db";

/** Quanto a IA gastou neste site desde que a geração começou ("R$ 0,42"). null = modelo sem preço na tabela. */
export async function gastoDoSite(negocioId: string, desde: Date): Promise<string | null> {
  const r = await db.gasto.aggregate({ where: { negocioId, tipo: "site", criadoEm: { gte: desde } }, _sum: { custoMicro: true } });
  const usd = (r._sum.custoMicro ?? 0) / 1_000_000;
  if (!usd) return null;
  return (usd * (await lerPrecos()).dolar).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
