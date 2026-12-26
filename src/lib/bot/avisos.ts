import "server-only";

import { configBot } from "@/lib/bot/config";
import { db } from "@/lib/db";
import { normalizarNumero } from "@/lib/telefone";
import { whatsapp } from "@/lib/whatsapp";

/**
 * Mensagens que o próprio sistema mandou (respostas do bot, avisos ao dono).
 * O WhatsApp devolve cada envio no webhook como "enviada por mim": sem esta
 * lista, o bot acharia que foi o dono digitando e pausaria a conversa.
 */
const g = globalThis as unknown as { __botEnviadas?: Map<string, number> };
const enviadas = (g.__botEnviadas ??= new Map());

export function marcarComoDoBot(id: string) {
  const agora = Date.now();
  enviadas.set(id, agora);
  if (enviadas.size > 500) for (const [k, t] of enviadas) if (agora - t > 30 * 60_000) enviadas.delete(k);
}
export const foiDoBot = (id: string) => enviadas.has(id);

/** Manda um aviso para o número do dono (Config do bot). Falha em silêncio: aviso nunca derruba atendimento. */
export async function avisarDono(texto: string) {
  const cfg = await configBot();
  const numero = normalizarNumero(cfg.numeroAlerta);
  if (!numero) return false;
  const cliente = await whatsapp();
  if (!cliente) return false;
  try {
    // O Baileys só envia para o endereço completo (JID); sem ele o aviso é recusado
    const destino = (await cliente.verificar(numero)) ?? numero;
    const r = await cliente.enviar(destino, texto, { primeira: false, digitandoMs: 500 });
    marcarComoDoBot(r.id);
    return true;
  } catch (e) {
    console.error("[bot] aviso ao dono falhou:", e instanceof Error ? e.message : e);
    return false;
  }
}

const numeroDe = (n: { whatsapp: string | null; whatsappJid: string | null }) => n.whatsapp ?? (n.whatsappJid ?? "").split("@")[0];

export async function avisoAtendimento(negocioId: string, motivo: string, ultimaMensagem: string) {
  const [cfg, n] = await Promise.all([configBot(), db.negocio.findUnique({ where: { id: negocioId }, select: { nome: true, whatsapp: true, whatsappJid: true } })]);
  if (!n) return;
  const numero = numeroDe(n);
  const painel = process.env.APP_URL ? `\n\nNo Garimpo: ${process.env.APP_URL.replace(/\/+$/, "")}/negocios/${negocioId}` : "";
  await avisarDono(
    `*Atendimento precisa de você*\nContato: ${n.nome || "sem nome"} (+${numero})\nMotivo: ${motivo.split(/\s*\|\s*/).join("\n")}\n\nÚltima mensagem: ${ultimaMensagem}\n\nAbrir conversa: https://wa.me/${numero}${painel}\n\nO bot pausou nessa conversa por ${cfg.pausaHoras}h. Pra reativar antes, mande #bot na conversa com o cliente.`,
  );
}

export async function avisarPagamento(negocioId: string, resumo: string) {
  const n = await db.negocio.findUnique({ where: { id: negocioId }, select: { nome: true, whatsapp: true, whatsappJid: true } });
  if (!n) return;
  await avisarDono(`*Pagamento recebido*\n${n.nome} (+${numeroDe(n)})\n${resumo}\n\nO card foi para Pago no Garimpo.`);
}
