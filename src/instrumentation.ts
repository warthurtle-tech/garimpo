/**
 * Roda uma vez quando o servidor sobe. Liga o relógio do bot de atendimento:
 * a cada 5 s chama /api/bot/tick neste mesmo servidor. O token é sorteado
 * aqui e só existe na memória do processo (ninguém de fora chama o tick).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { randomBytes } = await import("node:crypto");
  const token = randomBytes(24).toString("hex");
  process.env["BOT_TICK_TOKEN"] = token;
  const porta = process.env.PORT || "3000";
  const g = globalThis as unknown as { __botRelogio?: ReturnType<typeof setInterval> };
  if (g.__botRelogio) clearInterval(g.__botRelogio);
  g.__botRelogio = setInterval(() => {
    fetch(`http://127.0.0.1:${porta}/api/bot/tick`, { method: "POST", headers: { "x-bot-tick": token }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  }, 5000);
}
