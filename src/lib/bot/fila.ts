import "server-only";

import { configBot } from "@/lib/bot/config";
import { db } from "@/lib/db";
import { registrarEvento } from "@/lib/negocios";

/**
 * Fila do bot. Cada mensagem recebida empurra `responderEm` para "agora +
 * espera": assim as mensagens em sequência saem numa resposta só. O relógio
 * (/api/bot/tick) pega as conversas vencidas, trava a conversa (ocupadoAte)
 * e responde. Tudo no banco: reiniciar o sistema não perde mensagem.
 */

// Maior que o pior caso de um turno (6 chamadas de 90 s + revisor + reescrita + envio)
const LEASE_MS = 15 * 60_000;

/** Mensagem nova do lead: agenda a resposta (e cria o estado da conversa na primeira vez). */
export async function agendarBot(negocioId: string, recebidaEm: Date) {
  const cfg = await configBot();
  const responderEm = new Date(Date.now() + cfg.esperaSeg * 1000);
  const existe = await db.conversaBot.findUnique({ where: { negocioId }, select: { id: true } });
  if (existe) {
    await db.conversaBot.update({ where: { negocioId }, data: { responderEm, ultimaClienteEm: recebidaEm } });
    return;
  }
  // Primeira vez: o que já existia no card é histórico (contexto), não mensagem nova.
  const [nossas, delas] = await Promise.all([
    db.evento.count({ where: { negocioId, tipo: "MENSAGEM_ENVIADA", criadoEm: { lt: recebidaEm } } }),
    db.evento.count({ where: { negocioId, tipo: "RESPOSTA_RECEBIDA", criadoEm: { lt: recebidaEm } } }),
  ]);
  await db.conversaBot.create({
    data: {
      negocioId,
      responderEm,
      respondidoAte: new Date(recebidaEm.getTime() - 1),
      ultimaClienteEm: recebidaEm,
      // Nós falamos primeiro e esta é a primeira resposta: prospecção ativa
      tipo: nossas > 0 && delas === 0 ? "prospeccao" : "inbound",
    },
  });
}

/** Pausar nunca encurta uma pausa que já vale (painel, conversa pessoal). */
async function fimDaPausa(negocioId: string, horas: number) {
  const nova = new Date(Date.now() + horas * 3_600_000);
  const atual = (await db.conversaBot.findUnique({ where: { negocioId }, select: { pausadaAte: true } }))?.pausadaAte;
  return atual && atual > nova ? { ate: atual, mantida: true } : { ate: nova, mantida: false };
}

/** O dono escreveu pelo celular. Abordagem nova (o lead nunca respondeu) não pausa; no meio da conversa, o bot sai. */
export async function donoEscreveu(negocioId: string, abordagem: boolean) {
  const cfg = await configBot();
  if (abordagem) {
    await db.conversaBot.upsert({
      where: { negocioId },
      create: { negocioId, tipo: "prospeccao", ultimaBotEm: new Date(), respondidoAte: new Date() },
      update: { ultimaBotEm: new Date() },
    });
    return;
  }
  const { ate, mantida } = await fimDaPausa(negocioId, cfg.pausaHoras);
  if (mantida) {
    await db.conversaBot.update({ where: { negocioId }, data: { responderEm: null, respondidoAte: new Date() } });
    return;
  }
  await db.conversaBot.upsert({
    where: { negocioId },
    create: { negocioId, status: "dono", pausadaAte: ate, pausaMotivo: "Você respondeu pelo celular", respondidoAte: new Date() },
    update: { status: "dono", pausadaAte: ate, pausaMotivo: "Você respondeu pelo celular", responderEm: null, respondidoAte: new Date() },
  });
}

export async function pausarBot(negocioId: string, horas: number, motivo: string, status = "dono") {
  const { ate } = await fimDaPausa(negocioId, horas);
  await db.conversaBot.upsert({
    where: { negocioId },
    create: { negocioId, status, pausadaAte: ate, pausaMotivo: motivo },
    update: { status, pausadaAte: ate, pausaMotivo: motivo, responderEm: null },
  });
}

/** "#bot" no celular ou o botão no painel: o bot volta a responder esta conversa. */
export async function retomarBot(negocioId: string, motivo: string) {
  await db.conversaBot.upsert({
    where: { negocioId },
    create: { negocioId, respondidoAte: new Date() },
    // Responde já o que o cliente mandou depois da sua última mensagem (se houver)
    update: { status: "ativo", pausadaAte: null, pausaMotivo: null, aviso: null, turnos: 0, turnosDesde: null, responderEm: new Date() },
  });
  await db.negocio.update({ where: { id: negocioId }, data: { conversaPausada: false } });
  await registrarEvento({ negocioId, agente: "BOT", tipo: "NOTA", texto: `Bot reativado nesta conversa. ${motivo}` });
}

/** Trava a conversa para responder (uma de cada vez). false = já tem alguém respondendo. */
export async function pegarVez(id: string) {
  const agora = new Date();
  const r = await db.conversaBot.updateMany({
    where: { id, responderEm: { lte: agora }, OR: [{ ocupadoAte: null }, { ocupadoAte: { lt: agora } }] },
    data: { ocupadoAte: new Date(Date.now() + LEASE_MS) },
  });
  return r.count === 1;
}

/** Solta a conversa. Se chegou mensagem nova durante a resposta, ela continua agendada. */
export async function soltarVez(id: string, inicio: Date) {
  await db.conversaBot.updateMany({ where: { id, responderEm: { lte: inicio } }, data: { responderEm: null } });
  await db.conversaBot.update({ where: { id }, data: { ocupadoAte: null } });
}

export const vencidas = () =>
  db.conversaBot.findMany({
    where: { responderEm: { lte: new Date() }, OR: [{ ocupadoAte: null }, { ocupadoAte: { lt: new Date() } }] },
    orderBy: { responderEm: "asc" },
    take: 5,
    select: { id: true, negocioId: true },
  });
