import { pegarVez, vencidas } from "@/lib/bot/fila";
import { rodarFollowups } from "@/lib/bot/followup";
import { rodarProspeccao } from "@/lib/bot/prospeccao";
import { processarConversa } from "@/lib/bot/turno";
import { configBot } from "@/lib/bot/config";

export const dynamic = "force-dynamic";

/**
 * Relógio do bot: chamado a cada poucos segundos pelo próprio servidor
 * (src/instrumentation.ts), com um token que só existe na memória do processo.
 */

type Estado = { followupEm?: number; prospeccaoEm?: number; rodando?: Set<string>; extras?: boolean };
const g = globalThis as unknown as { __botTick?: Estado };
const estado = (g.__botTick ??= {});
const rodando = (estado.rodando ??= new Set());

export async function POST(req: Request) {
  const token = process.env["BOT_TICK_TOKEN"];
  if (!token || req.headers.get("x-bot-tick") !== token) return Response.json({ ok: false }, { status: 401 });
  const cfg = await configBot();
  if (!cfg.ligado) return Response.json({ ok: true, ligado: false });

  // Conversas com resposta vencida: cada uma roda em paralelo, uma vez só
  for (const c of await vencidas()) {
    if (rodando.has(c.id) || !(await pegarVez(c.id))) continue;
    rodando.add(c.id);
    void processarConversa(c.id)
      .then((r) => console.log(`[bot] ${c.negocioId}: ${r}`))
      .catch((e) => console.error("[bot] erro:", e))
      .finally(() => rodando.delete(c.id));
  }

  // Retomadas a cada 30 min e prospecção a cada minuto (uma de cada vez)
  const agora = Date.now();
  if (!estado.extras) {
    const followup = agora - (estado.followupEm ?? 0) > 30 * 60_000;
    const prospeccao = agora - (estado.prospeccaoEm ?? 0) > 60_000;
    if (followup || prospeccao) {
      estado.extras = true;
      if (followup) estado.followupEm = agora;
      if (prospeccao) estado.prospeccaoEm = agora;
      void (async () => {
        try {
          if (followup) console.log("[bot] follow-up:", await rodarFollowups());
          if (prospeccao) {
            const r = await rodarProspeccao();
            if (r.startsWith("abordou")) console.log("[bot] prospecção:", r);
          }
        } catch (e) {
          console.error("[bot] follow-up/prospecção:", e);
        } finally {
          estado.extras = false;
        }
      })();
    }
  }
  return Response.json({ ok: true });
}
