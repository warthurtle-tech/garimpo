import "server-only";

import type { GrupoId } from "@/lib/catalogo";
import { chavePix } from "@/lib/checkout/pix";
import { integracao } from "@/lib/config";
import { enviarEmail } from "@/lib/email";
import { testarProvedorRastro } from "@/lib/rastro";
import { testarIa } from "@/lib/ia/modelo";
import { testarVoz } from "@/lib/voz";
import { clienteDe } from "@/lib/whatsapp";
import { testarPages } from "@/lib/cloudflare-pages";
import { testarInstagram } from "@/lib/instagram";

/** Confere se as chaves salvas funcionam, sem cobrar nem enviar nada para cliente. */
export async function testarIntegracao(g: GrupoId, p: string, emailDoUsuario: string): Promise<{ ok: boolean; mensagem: string }> {
  if (g === "ia") return testarIa(p);
  if (g === "transcricao" || g === "voz") return testarVoz(g, p);
  if (g === "publicacao") return testarPages();
  if (g === "instagram") return testarInstagram();
  const v = await integracao(g, p);
  if (!v) return { ok: false, mensagem: "Salve as chaves antes de testar." };
  const pedir = async (url: string, headers: Record<string, string>) => {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    return { ok: r.ok, status: r.status, dados: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  };
  try {
    if (g === "checkout" && p === "mercadopago") {
      const r = await pedir("https://api.mercadopago.com/users/me", { authorization: `Bearer ${v.accessToken}` });
      return r.ok ? { ok: true, mensagem: `Conectado à conta ${r.dados.nickname ?? r.dados.email ?? ""}.` } : { ok: false, mensagem: `O Mercado Pago recusou o token (${r.status}).` };
    }
    if (g === "checkout" && p === "stripe") {
      const r = await pedir("https://api.stripe.com/v1/balance", { authorization: `Bearer ${v.secretKey}` });
      return r.ok ? { ok: true, mensagem: `Chave válida (${String(v.secretKey).startsWith("sk_test") ? "modo teste" : "produção"}).` } : { ok: false, mensagem: `A Stripe recusou a chave (${r.status}).` };
    }
    if (g === "checkout" && p === "asaas") {
      const base = v.sandbox === true ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
      const r = await pedir(`${base}/finance/balance`, { access_token: String(v.apiKey), "user-agent": "garimpo" });
      return r.ok ? { ok: true, mensagem: "Chave do Asaas válida." } : { ok: false, mensagem: `O Asaas recusou a chave (${r.status}).` };
    }
    if (g === "checkout" && p === "pix_manual") {
      if (!v.chave || !v.nome || !v.cidade) return { ok: false, mensagem: "Preencha chave, nome e cidade." };
      const chave = chavePix(String(v.chave));
      return chave ? { ok: true, mensagem: `Pronto: o QR do Pix sai com a chave ${chave}. Confira se é assim que ela está no seu banco.` } : { ok: false, mensagem: "Isso não parece uma chave Pix. Use CPF, CNPJ, celular com DDD, e-mail ou a chave aleatória." };
    }
    if (g === "whatsapp") {
      if (p === "meta" && !v.appSecret) return { ok: false, mensagem: "Falta o App secret: sem ele as mensagens que chegam são recusadas." };
      const s = await clienteDe(p, v).situacao();
      if (s.estado === "conectado") return { ok: true, mensagem: `Conectado${s.numero ? ` (${s.numero})` : ""}.` };
      if (s.estado === "fora_do_ar") return { ok: false, mensagem: s.detalhe ?? "Não respondeu." };
      return { ok: true, mensagem: "Chegou ao serviço. Falta conectar o número (QR code em Conversas)." };
    }
    if (g === "rastro") return await testarProvedorRastro(p, v);
    if (g === "email") {
      await enviarEmail(emailDoUsuario, "Teste do Garimpo", "<p>Se você recebeu isto, o e-mail está funcionando.</p>");
      return { ok: true, mensagem: `E-mail de teste enviado para ${emailDoUsuario}.` };
    }
  } catch (e) {
    // A internet e o Node avisam em inglês: aqui a falha de rede vira uma frase só.
    const rede = e instanceof Error && (e.message === "fetch failed" || e.name === "TimeoutError" || e.name === "AbortError");
    return { ok: false, mensagem: rede ? "Sem resposta de lá. Confira a internet e tente de novo." : e instanceof Error ? e.message : String(e) };
  }
  return { ok: false, mensagem: "Este provedor não tem teste." };
}
