import "server-only";

import { db } from "@/lib/db";

/**
 * Configuração do bot de atendimento (o que antes era o nó Config do n8n).
 * Os dois roteiros (prompts) ficam em chaves próprias porque são grandes.
 */

export type ConfigBot = {
  /** Desligado: as mensagens chegam e viram card, mas ninguém responde. */
  ligado: boolean;
  nomeAssistente: string;
  nomeEmpresa: string;
  nomeDono: string;
  horarioDono: string;
  /** Número que recebe os avisos ("Atendimento precisa de você"), com DDI e DDD. */
  numeroAlerta: string;
  /** Espera antes de responder, para juntar mensagens em sequência. */
  esperaSeg: number;
  /** Quanto tempo o bot fica calado quando o dono assume ou chama o dono. */
  pausaHoras: number;
  /** Anti-loop: mais respostas que isso numa hora = outro robô do outro lado. */
  maxRespostasHora: number;
  /** Números (com DDI) que o bot nunca responde. */
  ignorarNumeros: string[];
  followup: { ligado: boolean; dias: number[]; horaInicio: number; horaFim: number; maxPorRodada: number };
  /** Primeira mensagem automática para os cards em "Prévia pronta". O ritmo (horário, limite por dia, espaçamento) vem de Travas. */
  prospeccao: { ligada: boolean };
};

export const BOT_PADRAO: ConfigBot = {
  ligado: false,
  nomeAssistente: "",
  nomeEmpresa: "",
  nomeDono: "",
  horarioDono: "segunda a sexta, das 9h às 18h",
  numeroAlerta: "",
  esperaSeg: 25,
  pausaHoras: 2,
  maxRespostasHora: 20,
  ignorarNumeros: [],
  followup: { ligado: true, dias: [1, 2, 3, 4, 5, 6], horaInicio: 9, horaFim: 19, maxPorRodada: 10 },
  prospeccao: { ligada: false },
};

const CHAVE = "bot";
export const CHAVE_PROMPT = { sites: "bot.prompt.sites", encarte: "bot.prompt.encarte" } as const;
export type Roteiro = keyof typeof CHAVE_PROMPT;

export async function configBot(): Promise<ConfigBot> {
  const r = await db.config.findUnique({ where: { chave: CHAVE } });
  if (!r) return BOT_PADRAO;
  try {
    const v = JSON.parse(r.valor) as Partial<ConfigBot>;
    return { ...BOT_PADRAO, ...v, followup: { ...BOT_PADRAO.followup, ...v.followup }, prospeccao: { ...BOT_PADRAO.prospeccao, ...v.prospeccao } };
  } catch {
    return BOT_PADRAO;
  }
}

export async function salvarConfigBot(c: Partial<ConfigBot>) {
  const atual = await configBot();
  const valor = JSON.stringify({ ...atual, ...c });
  await db.config.upsert({ where: { chave: CHAVE }, update: { valor }, create: { chave: CHAVE, valor } });
}

export async function promptDo(roteiro: Roteiro): Promise<string> {
  const r = await db.config.findUnique({ where: { chave: CHAVE_PROMPT[roteiro] } });
  if (r?.valor.trim()) return r.valor;
  // Sem roteiro de encarte: usa o de sites.
  if (roteiro === "encarte") return promptDo("sites");
  return "";
}

export async function salvarPrompt(roteiro: Roteiro, texto: string) {
  await db.config.upsert({ where: { chave: CHAVE_PROMPT[roteiro] }, update: { valor: texto }, create: { chave: CHAVE_PROMPT[roteiro], valor: texto } });
}
