import { after } from "next/server";

import { integracao } from "@/lib/config";
import { receberMensagem } from "@/lib/conversa";
import { marcaValida } from "@/lib/webhooks";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Ctx = { conversionSource?: string; entryPointConversionSource?: string; externalAdReply?: { title?: string; body?: string; sourceType?: string } };
type Msg = {
  key?: { remoteJid?: string; remoteJidAlt?: string; fromMe?: boolean; id?: string };
  messageType?: string;
  contextInfo?: Ctx;
  message?: { conversation?: string; extendedTextMessage?: { text?: string; contextInfo?: Ctx }; imageMessage?: { caption?: string }; videoMessage?: { caption?: string }; documentMessage?: unknown; audioMessage?: { mimetype?: string }; messageContextInfo?: Ctx; base64?: string } & Record<string, unknown>;
  messageTimestamp?: number | string;
  pushName?: string;
};

/** Texto que entra no atendimento (igual ao Normalizar do n8n): mídia sem texto vira uma anotação; anúncio vem junto. */
function textoDa(m: Msg): string | null {
  const msg = m.message ?? {};
  const tipo = m.messageType || Object.keys(msg).find((k) => k !== "messageContextInfo" && k !== "base64") || "desconhecido";
  if (["reactionMessage", "stickerMessage", "protocolMessage", "senderKeyDistributionMessage"].includes(tipo)) return null;
  let t = msg.conversation || msg.extendedTextMessage?.text || msg.imageMessage?.caption || msg.videoMessage?.caption || "";
  if (!t) {
    if (tipo === "audioMessage" || msg.audioMessage) t = "[áudio]";
    else if (tipo === "imageMessage") t = "[O contato enviou uma imagem sem legenda]";
    else if (tipo === "documentMessage" || tipo === "documentWithCaptionMessage") t = "[O contato enviou um documento]";
    else t = `[O contato enviou uma mensagem do tipo ${tipo}]`;
  }
  const ctx = m.contextInfo || msg.extendedTextMessage?.contextInfo || msg.messageContextInfo || {};
  const ad = ctx.externalAdReply;
  if (ad && (ctx.conversionSource === "FB_Ads" || ctx.entryPointConversionSource === "ctwa_ad" || ad.sourceType === "ad")) {
    const resumo = String(ad.body || "").replace(/\s+/g, " ").trim().slice(0, 200);
    t = `[A pessoa chegou pelo anúncio "${ad.title || "sem título"}"${resumo ? ": " + resumo : ""}]\n${t}`;
  }
  return t;
}

/** Base64 do áudio: vem no webhook (se "Webhook base64" estiver ligado) ou é pedido à Evolution. */
function buscarAudio(m: Msg) {
  return async () => {
    if (m.message?.base64) return Buffer.from(m.message.base64, "base64");
    const v = await integracao("whatsapp", "evolution");
    if (!v) throw new Error("Evolution sem configuração");
    const r = await fetch(`${String(v.url).replace(/\/+$/, "")}/chat/getBase64FromMediaMessage/${encodeURIComponent(String(v.instancia))}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: String(v.apiKey) },
      body: JSON.stringify({ message: { key: { id: m.key?.id } }, convertToMp4: false }),
      signal: AbortSignal.timeout(30_000),
    });
    const d = (await r.json().catch(() => ({}))) as { base64?: string };
    if (!r.ok || !d.base64) throw new Error(`Evolution não devolveu o áudio (${r.status})`);
    return Buffer.from(d.base64, "base64");
  };
}

const gl = globalThis as unknown as { __filasEvolution?: Map<string, Promise<void>> };
const filas = (gl.__filasEvolution ??= new Map());

export async function POST(req: Request) {
  if (!(await marcaValida("evolution", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const e = (await req.json().catch(() => ({}))) as { event?: string; data?: Msg | Msg[] };
  if (!/messages[._]upsert/i.test(e.event ?? "")) return Response.json({ ok: true });
  for (const m of Array.isArray(e.data) ? e.data : e.data ? [e.data] : []) {
    const jid = m.key?.remoteJid ?? "";
    if (!m.key?.id || !jid || jid.endsWith("@g.us") || jid.endsWith("@newsletter") || jid.includes("broadcast")) continue;
    const texto = textoDa(m);
    if (!texto) continue;
    const alt = m.key.remoteJidAlt?.endsWith("@s.whatsapp.net") ? m.key.remoteJidAlt : jid.endsWith("@s.whatsapp.net") ? jid : null;
    // Não segura a Evolution (a "enviada por mim" espera alguns segundos antes de decidir quem escreveu),
    // mas grava uma de cada vez por conversa: mensagens rápidas de um contato novo não viram dois cards.
    const id = m.key.id;
    const deMim = !!m.key.fromMe;
    const anterior = filas.get(jid) ?? Promise.resolve();
    const vez: Promise<void> = anterior.then(() => receberMensagem({ id, destino: jid, telefone: alt ? alt.split("@")[0] : null, deMim, texto, em: new Date(Number(m.messageTimestamp ?? 0) * 1000 || Date.now()), nome: m.pushName ?? null, audio: m.message?.audioMessage ? { buscar: buscarAudio(m), mime: m.message.audioMessage.mimetype ?? "audio/ogg" } : null })).catch((e: unknown) => console.error("[evolution] mensagem não gravada:", e instanceof Error ? e.message : e)).then(() => undefined);
    filas.set(jid, vez);
    void vez.finally(() => filas.get(jid) === vez && filas.delete(jid));
    // Na Vercel a função para depois da resposta: o after segura até a mensagem ser gravada
    after(() => vez);
  }
  return Response.json({ ok: true });
}
