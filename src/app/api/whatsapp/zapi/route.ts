import { receberMensagem } from "@/lib/conversa";
import { marcaValida } from "@/lib/webhooks";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Msg = {
  messageId?: string;
  phone?: string;
  fromMe?: boolean;
  isGroup?: boolean;
  text?: { message?: string };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string; fileName?: string };
  location?: { name?: string; address?: string };
  contact?: { displayName?: string };
  buttonsResponseMessage?: { message?: string };
  listResponseMessage?: { title?: string; message?: string };
  audio?: { audioUrl?: string; mimeType?: string };
  momment?: number;
  senderName?: string;
  chatName?: string;
};

/** Texto que entra no atendimento: mídia sem legenda vira uma anotação, como na Evolution. null = figurinha, reação, aviso. */
function textoDa(m: Msg): string | null {
  const t = m.text?.message || m.image?.caption || m.video?.caption || m.document?.caption || m.buttonsResponseMessage?.message || m.listResponseMessage?.title || m.listResponseMessage?.message;
  if (t) return t;
  if (m.audio) return "[áudio]";
  if (m.image) return "[O contato enviou uma imagem sem legenda]";
  if (m.video) return "[O contato enviou um vídeo sem legenda]";
  if (m.document) return `[O contato enviou um documento${m.document.fileName ? `: ${m.document.fileName}` : ""}]`;
  if (m.location) return `[O contato enviou uma localização${m.location.address || m.location.name ? `: ${m.location.address || m.location.name}` : ""}]`;
  if (m.contact) return `[O contato enviou um contato${m.contact.displayName ? `: ${m.contact.displayName}` : ""}]`;
  return null;
}

/** Webhook "ao receber" da Z-API. */
export async function POST(req: Request) {
  if (!(await marcaValida("zapi", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const m = (await req.json().catch(() => ({}))) as Msg;
  if (!m.messageId || !m.phone || m.isGroup) return Response.json({ ok: true });
  const texto = textoDa(m);
  if (!texto) return Response.json({ ok: true });
  await receberMensagem({ id: m.messageId, destino: m.phone, telefone: m.phone, deMim: !!m.fromMe, texto,
    em: new Date(m.momment ?? Date.now()),
    nome: m.senderName ?? m.chatName ?? null,
    audio: m.audio?.audioUrl
      ? {
          mime: m.audio.mimeType ?? "audio/ogg",
          buscar: async () => {
            const r = await fetch(m.audio!.audioUrl!, { signal: AbortSignal.timeout(30_000) });
            if (!r.ok) throw new Error(`Z-API: áudio indisponível (${r.status})`);
            return Buffer.from(await r.arrayBuffer());
          },
        }
      : null,
  });
  return Response.json({ ok: true });
}
