import "server-only";

import { conferirPagamento } from "@/lib/checkout";
import { enderecoPublico } from "@/lib/config";
import { assinar, iguais } from "@/lib/cripto";

/** Marca na URL para provedores que não assinam o webhook (Evolution, Z-API). */
export const marcaWebhook = async (provedor: string) => (await assinar(`webhook:${provedor}`)).slice(0, 24);
export const marcaValida = async (provedor: string, t: string | null) => !!t && iguais(t, await marcaWebhook(provedor));

/** O provedor de pagamento avisou, mas não deu para conferir com ele agora: 502 faz ele avisar de novo depois. */
export async function conferirNoWebhook(cobrancaId: string, pagamentoId?: string) {
  try {
    await conferirPagamento(cobrancaId, { pagamentoId, lancar: true });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[webhook] pagamento não conferido:", e instanceof Error ? e.message : e);
    return Response.json({ ok: false, erro: "provedor_sem_resposta" }, { status: 502 });
  }
}

/** Endereços que a pessoa cola no painel de cada provedor. */
export async function enderecosWebhook() {
  const b = await enderecoPublico();
  return {
    mercadopago: [`${b}/api/webhooks/mercadopago`],
    stripe: [`${b}/api/webhooks/stripe`],
    asaas: [`${b}/api/webhooks/asaas`],
    evolution: [`${b}/api/whatsapp/evolution?t=${await marcaWebhook("evolution")}`],
    meta: [`${b}/api/whatsapp/meta`],
    zapi: [`${b}/api/whatsapp/zapi?t=${await marcaWebhook("zapi")}`],
  } as Record<string, string[]>;
}
