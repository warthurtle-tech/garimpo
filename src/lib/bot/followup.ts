import "server-only";

import { avisarDono } from "@/lib/bot/avisos";
import { viciosAtivos } from "@/lib/bot/cerebro";
import { configBot, promptDo, type Roteiro } from "@/lib/bot/config";
import { fichaDo, historicoDe } from "@/lib/bot/turno";
import { estilo, limparSaida, polir, REGRA_LISTA_NEGRA, tempoDigitando } from "@/lib/bot/texto";
import { configConversa } from "@/lib/config";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";
import { db } from "@/lib/db";
import { chamarIa } from "@/lib/ia/modelo";
import { registrarEvento } from "@/lib/negocios";
import { mesmoNumero } from "@/lib/telefone";
import { dentroDoHorario } from "@/lib/travas";
import { WhatsappIndisponivel } from "@/lib/whatsapp";

/**
 * Retomada de quem sumiu (o fluxo "follow-up" do n8n): até 3 tentativas
 * (1, 3 e 7 dias), só para quem chamou primeiro, dentro do horário.
 */

const INSTRUCOES = `# Agora você vai escrever um FOLLOW-UP

O contato parou de responder e você vai retomar a conversa. Escreva UMA mensagem curta (1 ou 2 frases), no mesmo jeito de falar de sempre, que:
- retome o ponto exato onde a conversa parou, usando o que a pessoa contou (segmento, o que precisa, dúvida que ficou)
- traga um motivo real para responder agora
- termine com uma pergunta fácil de responder

Conforme a tentativa:
- Tentativa 1 (1 dia sem resposta): retome a última dúvida ou o último ponto da conversa
- Tentativa 2 (cerca de 3 dias): traga algo útil, como o link de um trabalho do portfólio do mesmo segmento dela ou um esclarecimento sobre o que ela perguntou
- Tentativa 3 (cerca de 7 dias, a última): pergunte com leveza se ainda faz sentido conversar sobre o projeto, deixando a porta aberta e sem pressão

## Se a conversa é de prospecção ativa e a pessoa respondeu mas depois sumiu
A abordagem de prospecção é direta: mostrar um trabalho do segmento dela e oferecer uma prévia do site sem compromisso.
- Tentativa 1: se a prévia sem compromisso ainda não foi oferecida na conversa, ofereça agora, junto com o link de UM trabalho do portfólio do mesmo segmento (ou o mais parecido), descrito só com o que está no portfólio. Se a prévia já foi oferecida, retome-a com um benefício concreto (aparecer no Google quando procurarem pelo serviço dela, passar mais confiança que só o Instagram).
- Tentativa 2: reforce a prévia com outro ângulo, curto, e uma pergunta de sim/não.

Proibido: começar com "Enquanto isso", "só passando para saber", "conseguiu ver minha mensagem?", cobrar resposta, se apresentar de novo, repetir algo que você já disse, inventar promoção ou prazo.

Se pela conversa não fizer sentido retomar (a pessoa disse que não quer, já fechou com outro, pediu para parar, a conversa terminou de forma natural, ou a mensagem do dono não é uma abordagem comercial, e sim assunto pessoal, com amigo, família, cliente atual ou fornecedor), responda só: [[SEM_FOLLOWUP]]

Responda só com o texto da mensagem, sem marcadores de lead e sem ---`;

const ESPERA_DIAS = [1, 2, 4];

export async function rodarFollowups(): Promise<string> {
  const cfg = await configBot();
  if (!cfg.ligado || !cfg.followup.ligado) return "desligado";
  const { dias, horaInicio, horaFim } = cfg.followup;
  const horario = (h: number) => `${String(h).padStart(2, "0")}:00`;
  // Aqui domingo é 7; em Travas é 0
  if (!dentroDoHorario({ ligado: true, inicio: horario(horaInicio), fim: horario(horaFim), dias: dias.map((d) => d % 7) })) return "fora do horário";
  const cc = await configConversa();

  const candidatos = await db.conversaBot.findMany({
    where: {
      status: "ativo",
      tipo: { not: "prospeccao" },
      semFollowup: false,
      followups: { lt: 3 },
      ultimaBotEm: { not: null },
      responderEm: null,
      OR: [{ pausadaAte: null }, { pausadaAte: { lt: new Date() } }],
      negocio: { conversaPausada: false, etapa: { notIn: ["DESCARTADO", "ENTREGUE"] } },
    },
    include: { negocio: { select: { id: true, nome: true, whatsapp: true, whatsappJid: true } } },
    orderBy: { ultimaBotEm: "asc" },
    take: 50,
  });
  const agora = Date.now();
  const vencidos = candidatos
    .filter((c) => (!c.ultimaClienteEm || c.ultimaBotEm! > c.ultimaClienteEm) && agora - c.ultimaBotEm!.getTime() > ESPERA_DIAS[Math.min(c.followups, 2)] * 86_400_000)
    .filter((c) => !cc.somenteTeste || mesmoNumero(c.negocio.whatsapp ?? c.negocio.whatsappJid?.split("@")[0], cc.numerosTeste))
    .slice(0, cfg.followup.maxPorRodada);

  let enviados = 0;
  for (const c of vencidos) {
    // Reserva a conversa (ninguém responde ao mesmo tempo)
    const r = await db.conversaBot.updateMany({ where: { id: c.id, OR: [{ ocupadoAte: null }, { ocupadoAte: { lt: new Date() } }], responderEm: null }, data: { ocupadoAte: new Date(Date.now() + 5 * 60_000) } });
    if (!r.count) continue;
    const tentativa = c.followups + 1;
    // Conta a tentativa assim que algo sai (ou pode ter saído): senão a próxima rodada mandaria de novo
    const contar = () => db.conversaBot.update({ where: { id: c.id }, data: { followups: tentativa, ultimaBotEm: new Date() } });
    try {
      const eventos = await historicoDe(c.negocioId);
      const historico = eventos
        .filter((e) => !e.automatica)
        .slice(-20)
        .map((e) => `${e.tipo === "RESPOSTA_RECEBIDA" ? "Cliente" : "Assistente"}: ${e.transcricao || e.texto}`)
        .join("\n");
      const roteiro: Roteiro = c.roteiro === "encarte" ? "encarte" : "sites";
      const { vicios, extra } = await viciosAtivos();
      const ficha = await fichaDo(c.negocioId, c.tipo);
      const ia = await chamarIa({
        sistema: `${await promptDo(roteiro)}\n\n${INSTRUCOES}\n\n# Palavras proibidas\n${REGRA_LISTA_NEGRA}${extra}`,
        mensagens: [
          {
            papel: "usuario",
            texto: `Tentativa de follow-up: ${tentativa} de 3\nHoras desde a sua última mensagem: ${Math.round((agora - c.ultimaBotEm!.getTime()) / 3_600_000)}\nNome no WhatsApp: ${c.negocio.nome || "(sem nome)"}\n${ficha ? ficha + "\n" : ""}\nConversa até agora:\n${historico || "(sem histórico)"}\n\nEscreva o follow-up agora.`,
          },
        ],
        maxTokens: 4096,
        uso: { tipo: "followup", negocioId: c.negocioId },
      });
      if (/\[\[\s*SEM_FOLLOWUP/i.test(ia.texto)) {
        await db.conversaBot.update({ where: { id: c.id }, data: { semFollowup: true } });
        await registrarEvento({ negocioId: c.negocioId, agente: "BOT", tipo: "NOTA", texto: "Sem retomada: pela conversa, não faz sentido chamar de novo." });
        continue;
      }
      const t = limparSaida(ia.texto).replace(/\[\[[\s\S]*?\]\]/g, "").replace(/^\s*---\s*$/gm, "");
      const ln = polir(estilo(t), vicios);
      // Vazia ou com frase barrada: não manda agora (a próxima rodada escreve de novo)
      if (!ln.texto || ln.restantes.length) continue;
      const baloes = ln.texto.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3);
      for (const b of baloes) {
        const digitando = tempoDigitando(b);
        await enviarMensagem(c.negocioId, b, { agente: "BOT", agenteNome: cfg.nomeAssistente || "Bot" }, { manual: true, ignorarListaNegra: true, porIa: true, digitandoMs: digitando });
        await contar();
        // O "digitando" já acontece na Evolution (delay): aqui só um respiro
        await new Promise((ok) => setTimeout(ok, 600 + Math.random() * 900));
      }
      enviados++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (e instanceof WhatsappIndisponivel) {
        await contar();
        await avisarDono(`Retomada (follow-up) com envio incerto para ${c.negocio.nome}: confira no WhatsApp se saiu. ${msg}`);
      } else if (!(e instanceof EnvioBloqueado)) console.error("[bot] follow-up falhou:", msg);
    } finally {
      await db.conversaBot.update({ where: { id: c.id }, data: { ocupadoAte: null } });
    }
  }
  return `${enviados} retomada(s)`;
}
