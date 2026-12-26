import "server-only";

import { createHmac } from "node:crypto";

import { pixCopiaCola } from "@/lib/checkout/pix";
import { ativo, enderecoPublico, integracao, type Valores } from "@/lib/config";
import { aleatorio, iguais } from "@/lib/cripto";
import { db } from "@/lib/db";
import { enviarEmailAdmin } from "@/lib/email";
import { moverEtapa, registrarEvento } from "@/lib/negocios";
import { brl } from "@/lib/etapas";

/**
 * Cobranças: um link /pagar/{token} que abre o pagamento no provedor ligado.
 * Cada provedor sabe criar o pagamento e conferir se foi pago; o webhook
 * só acelera — a página /pagar também confere sozinha quando é aberta.
 */

export type NovaCobranca = {
  titulo: string;
  valor: number; // centavos
  descricao?: string | null;
  email?: string | null;
  nomeCliente?: string | null;
  negocioId?: string | null;
  validadeDias?: number;
  agenteNome?: string | null;
};

type Criado = { externoId: string | null; urlPagamento: string | null; pixCopiaCola: string | null };

async function json<T>(r: Response, quem: string): Promise<T> {
  const t = await r.text();
  if (!r.ok) throw new Error(`${quem} respondeu ${r.status}: ${t.slice(0, 300)}`);
  return JSON.parse(t) as T;
}

/** Consulta no provedor. null = não existe; provedor fora do ar ou chave recusada lança (não é "não pagou"). */
async function consultar<T>(url: string, headers: Record<string, string>, quem: string): Promise<T | null> {
  const r = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  return r.status === 404 ? null : json<T>(r, quem);
}

// ------------------------------------------------------------ Mercado Pago

async function criarMercadoPago(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { authorization: `Bearer ${v.accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      items: [{ id: token, title: c.titulo.slice(0, 250), description: c.descricao ?? undefined, quantity: 1, unit_price: c.valor / 100, currency_id: "BRL" }],
      external_reference: token,
      notification_url: base.startsWith("https://") ? `${base}/api/webhooks/mercadopago` : undefined,
      back_urls: { success: `${base}/pagar/${token}`, pending: `${base}/pagar/${token}`, failure: `${base}/pagar/${token}` },
      auto_return: base.startsWith("https://") ? "approved" : undefined,
      payer: c.email ? { email: c.email } : undefined,
      statement_descriptor: undefined,
    }),
  });
  const p = await json<{ id: string; init_point: string }>(r, "Mercado Pago");
  return { externoId: p.id, urlPagamento: p.init_point, pixCopiaCola: null };
}

/** Pix na própria página (QR na hora). */
export async function pixMercadoPago(cobrancaId: string, email: string) {
  const c = await db.cobranca.findUniqueOrThrow({ where: { id: cobrancaId } });
  const v = await integracao("checkout", "mercadopago");
  if (!v) throw new Error("Mercado Pago não configurado.");
  const base = await enderecoPublico();
  const r = await fetch("https://api.mercadopago.com/v1/payments", {
    method: "POST",
    headers: { authorization: `Bearer ${v.accessToken}`, "content-type": "application/json", "x-idempotency-key": `${c.token}-pix-${email}` },
    body: JSON.stringify({
      transaction_amount: c.valor / 100,
      description: c.titulo.slice(0, 250),
      payment_method_id: "pix",
      payer: { email },
      external_reference: c.token,
      notification_url: base.startsWith("https://") ? `${base}/api/webhooks/mercadopago` : undefined,
    }),
  });
  const p = await json<{ id: number; point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } } }>(r, "Mercado Pago");
  const qr = p.point_of_interaction?.transaction_data?.qr_code ?? null;
  await db.cobranca.update({ where: { id: c.id }, data: { pixCopiaCola: qr, email: c.email ?? email, status: "PENDENTE" } });
  return { copiaCola: qr, imagem: p.point_of_interaction?.transaction_data?.qr_code_base64 ?? null, pagamentoId: String(p.id) };
}

async function conferirMercadoPago(v: Valores, token: string, pagamentoId?: string): Promise<boolean> {
  const h = { authorization: `Bearer ${v.accessToken}` };
  if (pagamentoId) {
    const p = await consultar<{ status?: string; external_reference?: string }>(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(pagamentoId)}`, h, "Mercado Pago");
    if (p?.status === "approved" && p.external_reference === token) return true;
  }
  // Este pagamento não valeu, mas outro da mesma cobrança pode ter valido (cartão recusado e depois Pix)
  const d = await consultar<{ results?: unknown[] }>(`https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(token)}&status=approved`, h, "Mercado Pago");
  return !!d?.results?.length;
}

/** Assinatura do webhook do Mercado Pago (x-signature: ts=..,v1=..). */
export function assinaturaMercadoPagoValida(segredo: string, cabecalho: string | null, requestId: string | null, dataId: string | null) {
  if (!cabecalho) return false;
  const partes = Object.fromEntries(cabecalho.split(",").map((p) => p.trim().split("=") as [string, string]));
  if (!partes.ts || !partes.v1) return false;
  const manifesto = `${dataId ? `id:${dataId.toLowerCase()};` : ""}${requestId ? `request-id:${requestId};` : ""}ts:${partes.ts};`;
  return iguais(createHmac("sha256", segredo).update(manifesto).digest("hex"), partes.v1);
}

// ------------------------------------------------------------ Stripe

const formulario = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString();

async function criarStripe(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${v.secretKey}`, "content-type": "application/x-www-form-urlencoded" },
    body: formulario({
      mode: "payment",
      "line_items[0][quantity]": 1,
      "line_items[0][price_data][currency]": String(v.moeda || "brl").toLowerCase(),
      "line_items[0][price_data][unit_amount]": c.valor,
      "line_items[0][price_data][product_data][name]": c.titulo.slice(0, 250),
      "line_items[0][price_data][product_data][description]": c.descricao ?? undefined,
      client_reference_id: token,
      customer_email: c.email ?? undefined,
      success_url: `${base}/pagar/${token}?pronto=1`,
      cancel_url: `${base}/pagar/${token}`,
      "metadata[token]": token,
    }),
  });
  const s = await json<{ id: string; url: string }>(r, "Stripe");
  return { externoId: s.id, urlPagamento: s.url, pixCopiaCola: null };
}

async function conferirStripe(v: Valores, sessaoId: string | null): Promise<boolean> {
  if (!sessaoId) return false;
  const s = await consultar<{ payment_status?: string }>(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessaoId)}`, { authorization: `Bearer ${v.secretKey}` }, "Stripe");
  return s?.payment_status === "paid";
}

export function assinaturaStripeValida(segredo: string, cabecalho: string | null, corpo: string) {
  if (!cabecalho) return false;
  const partes = cabecalho.split(",").map((p) => p.split("=") as [string, string]);
  const t = partes.find(([k]) => k === "t")?.[1];
  const v1s = partes.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !v1s.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const esperado = createHmac("sha256", segredo).update(`${t}.${corpo}`).digest("hex");
  return v1s.some((v) => iguais(v, esperado));
}

// ------------------------------------------------------------ Asaas

const baseAsaas = (v: Valores) => (v.sandbox === true ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");

async function criarAsaas(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetch(`${baseAsaas(v)}/paymentLinks`, {
    method: "POST",
    headers: { access_token: String(v.apiKey), "content-type": "application/json", "user-agent": "garimpo" },
    body: JSON.stringify({
      name: c.titulo.slice(0, 250),
      description: c.descricao ?? undefined,
      value: c.valor / 100,
      billingType: "UNDEFINED",
      chargeType: "DETACHED",
      dueDateLimitDays: 5,
      externalReference: token,
      callback: base.startsWith("https://") ? { successUrl: `${base}/pagar/${token}`, autoRedirect: true } : undefined,
    }),
  });
  const l = await json<{ id: string; url: string }>(r, "Asaas");
  return { externoId: l.id, urlPagamento: l.url, pixCopiaCola: null };
}

async function conferirAsaas(v: Valores, linkId: string | null): Promise<boolean> {
  if (!linkId) return false;
  const d = await consultar<{ data?: { status?: string; paymentLink?: string | null }[] }>(`${baseAsaas(v)}/payments?paymentLink=${encodeURIComponent(linkId)}&limit=100`, { access_token: String(v.apiKey), "user-agent": "garimpo" }, "Asaas");
  // Confere o link em cada uma: se o Asaas ignorar o filtro, vêm os pagamentos da conta inteira
  return (d?.data ?? []).some((p) => p.paymentLink === linkId && ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(p.status ?? ""));
}

// ------------------------------------------------------------ comum

export async function criarCobranca(c: NovaCobranca, req?: Request) {
  const a = await ativo("checkout");
  if (!a) throw new Error("Nenhum checkout ligado. Escolha um em Conexões → Checkout.");
  if (!Number.isInteger(c.valor) || c.valor < 100) throw new Error("Valor mínimo: R$ 1,00 (em centavos: 100).");
  const token = aleatorio(12).replace(/[^A-Za-z0-9]/g, "").slice(0, 14) + aleatorio(3).replace(/[^A-Za-z0-9]/g, "");
  const base = await enderecoPublico(req);
  let criado: Criado;
  if (a.id === "mercadopago") criado = await criarMercadoPago(a.valores, c, token, base);
  else if (a.id === "stripe") criado = await criarStripe(a.valores, c, token, base);
  else if (a.id === "asaas") criado = await criarAsaas(a.valores, c, token, base);
  else if (a.id === "pix_manual")
    criado = { externoId: null, urlPagamento: null, pixCopiaCola: pixCopiaCola({ chave: String(a.valores.chave), nome: String(a.valores.nome), cidade: String(a.valores.cidade), valorCentavos: c.valor, txid: token }) };
  else throw new Error("Checkout desconhecido.");

  const cobranca = await db.cobranca.create({
    data: {
      token,
      titulo: c.titulo.slice(0, 200),
      descricao: c.descricao ?? null,
      valor: c.valor,
      email: c.email ?? null,
      nomeCliente: c.nomeCliente ?? null,
      provedor: a.id,
      negocioId: c.negocioId ?? null,
      agenteNome: c.agenteNome ?? null,
      expiraEm: new Date(Date.now() + (c.validadeDias ?? 7) * 86_400_000),
      ...criado,
    },
  });
  if (c.negocioId) {
    await registrarEvento({ negocioId: c.negocioId, agente: c.agenteNome ? "AGENTE" : "CHECKOUT", agenteNome: c.agenteNome, tipo: "COBRANCA", texto: `Link de pagamento: ${c.titulo} (${brl(c.valor)})` });
  }
  return { ...cobranca, link: `${base}/pagar/${token}` };
}

/** Fecha o link no provedor. Pix direto não tem como ser cancelado. */
async function fecharNoProvedor(c: { provedor: string; externoId: string | null }) {
  const v = await integracao("checkout", c.provedor);
  if (!v || !c.externoId) return;
  const id = encodeURIComponent(c.externoId);
  let r: Response;
  if (c.provedor === "stripe") r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${id}/expire`, { method: "POST", headers: { authorization: `Bearer ${v.secretKey}` }, signal: AbortSignal.timeout(20_000) });
  else if (c.provedor === "asaas") r = await fetch(`${baseAsaas(v)}/paymentLinks/${id}`, { method: "DELETE", headers: { access_token: String(v.apiKey), "user-agent": "garimpo" }, signal: AbortSignal.timeout(20_000) });
  else if (c.provedor === "mercadopago")
    r = await fetch(`https://api.mercadopago.com/checkout/preferences/${id}`, {
      method: "PUT",
      headers: { authorization: `Bearer ${v.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ expires: true, expiration_date_to: new Date().toISOString() }),
      signal: AbortSignal.timeout(20_000),
    });
  else return;
  if (!r.ok) throw new Error(`${c.provedor} respondeu ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

/** Cancela aqui e fecha o link no provedor. Se mesmo assim o dinheiro cair, o webhook registra. */
export async function cancelar(cobrancaId: string) {
  const r = await db.cobranca.updateMany({ where: { id: cobrancaId, status: { notIn: ["PAGA", "CANCELADA"] } }, data: { status: "CANCELADA" } });
  if (!r.count) return;
  const c = await db.cobranca.findUniqueOrThrow({ where: { id: cobrancaId }, select: { provedor: true, externoId: true } });
  await fecharNoProvedor(c).catch((e) => console.error("[checkout] cancelada aqui, mas o link não fechou no provedor:", e instanceof Error ? e.message : e));
}

/** Pergunta ao provedor se já foi pago; se sim, confirma. `lancar`: provedor sem resposta vira erro (o webhook devolve e o provedor avisa de novo). */
export async function conferirPagamento(cobrancaId: string, opcoes: { pagamentoId?: string; lancar?: boolean } = {}) {
  const c = await db.cobranca.findUnique({ where: { id: cobrancaId } });
  // Cancelada também é conferida: o cliente pode ter pago um Pix ou um link que já estava aberto
  if (!c || c.status === "PAGA") return !!c;
  const v = await integracao("checkout", c.provedor);
  if (!v) return false;
  let pago = false;
  try {
    if (c.provedor === "mercadopago") pago = await conferirMercadoPago(v, c.token, opcoes.pagamentoId);
    else if (c.provedor === "stripe") pago = await conferirStripe(v, c.externoId);
    else if (c.provedor === "asaas") pago = await conferirAsaas(v, c.externoId);
  } catch (e) {
    if (opcoes.lancar) throw e;
  }
  if (pago) await confirmarPagamento(c.id, "provedor");
  return pago;
}

export async function confirmarPagamento(cobrancaId: string, como: "provedor" | "manual") {
  // Dinheiro confirmado pelo provedor entra mesmo em cobrança cancelada; à mão, não
  const cancelada = como === "provedor" && (await db.cobranca.findUnique({ where: { id: cobrancaId }, select: { status: true } }))?.status === "CANCELADA";
  const r = await db.cobranca.updateMany({ where: { id: cobrancaId, status: { notIn: cancelada ? ["PAGA"] : ["PAGA", "CANCELADA"] } }, data: { status: "PAGA", pagaEm: new Date() } });
  if (!r.count) return false;
  const c = await db.cobranca.findUniqueOrThrow({ where: { id: cobrancaId } });
  if (c.negocioId) {
    const n = await db.negocio.findUnique({ where: { id: c.negocioId }, select: { valorFechado: true, etapa: true } });
    await registrarEvento({ negocioId: c.negocioId, agente: "CHECKOUT", tipo: "PAGAMENTO", texto: `Pagou ${brl(c.valor)} (${c.titulo})${como === "manual" ? " · confirmado à mão" : ""}${cancelada ? " · a cobrança estava cancelada" : ""}` });
    // Já em produção ou entregue: só soma o valor, não volta a etapa.
    if (n?.etapa === "PRODUCAO" || n?.etapa === "ENTREGUE") await db.negocio.update({ where: { id: c.negocioId }, data: { valorFechado: (n.valorFechado ?? 0) + c.valor } });
    else await moverEtapa(c.negocioId, "FECHADO", { agente: "CHECKOUT" }, { valorFechado: (n?.valorFechado ?? 0) + c.valor });
    await import("@/lib/bot/avisos").then((m) => m.avisarPagamento(c.negocioId!, `${c.titulo} · ${brl(c.valor)}`)).catch(() => null);
  }
  await enviarEmailAdmin(`Pagamento recebido: ${brl(c.valor)}`, `<p><b>${c.titulo}</b> foi pago${c.nomeCliente ? ` por ${c.nomeCliente}` : ""}${c.email ? ` (${c.email})` : ""}.</p>${cancelada ? "<p>Atenção: essa cobrança estava cancelada.</p>" : ""}`).catch(() => null);
  return true;
}
