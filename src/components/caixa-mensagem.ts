"use client";

import { useSyncExternalStore } from "react";

import type { Resultado } from "@/components/cliente";

/**
 * A caixa de escrever de cada conversa, guardada fora da tela. O WhatsApp leva alguns
 * segundos para soltar a mensagem, e nesse tempo dá para escrever a próxima, abrir outra
 * conversa e voltar.
 */
export type Modo = "escrever" | "ia";
export type ACaminho = {
  id: number;
  texto: string;
  em: Date;
  /** Pedido para a IA: o texto dela ainda vem. */
  ia?: boolean;
  /** A gravação, para ouvir enquanto ela sobe. */
  audio?: string;
  /** Já saiu: o registro dela no servidor. Quando ele aparece na conversa, esta dá lugar a ele. */
  registro?: string;
};
/** Por que não saiu. `repetir` manda a mesma gravação outra vez, para você não precisar gravar de novo. */
export type Falha = { texto: string; listaNegra?: boolean; repetir?: () => void };
type Caixa = { texto: string; modo: Modo; erro: Falha | null; saindo: ACaminho[] };

const VAZIA: Caixa = { texto: "", modo: "escrever", erro: null, saindo: [] };
const SEM_RESPOSTA = "Sem resposta do servidor. Veja se a mensagem saiu antes de mandar de novo.";
const caixas = new Map<string, Caixa>();
const filas = new Map<string, Promise<void>>();
const ouvintes = new Set<() => void>();
let total = 0;

/** O que foi digitado e não enviado também fica nesta aba, para voltar se a página recarregar. */
const chave = (conversa: string) => `garimpo:digitando:${conversa}`;

export function lerCaixa(conversa: string): Caixa {
  let c = caixas.get(conversa);
  if (!c) {
    let texto = "";
    try {
      texto = sessionStorage.getItem(chave(conversa)) ?? "";
    } catch {
      /* sem armazenamento */
    }
    c = texto ? { ...VAZIA, texto } : VAZIA;
    caixas.set(conversa, c);
  }
  return c;
}

/** Fechar a aba com mensagem ainda por sair: o navegador pergunta antes. */
const segurar = (e: BeforeUnloadEvent) => e.preventDefault();

export function mudarCaixa(conversa: string, parte: Partial<Caixa>) {
  const c = { ...lerCaixa(conversa), ...parte };
  caixas.set(conversa, c);
  try {
    // Pedido para a IA não fica guardado: depois de recarregar, pareceria mensagem para o cliente.
    if (c.texto && c.modo === "escrever") sessionStorage.setItem(chave(conversa), c.texto);
    else sessionStorage.removeItem(chave(conversa));
  } catch {
    /* sem armazenamento */
  }
  if ([...caixas.values()].some((x) => x.saindo.some((m) => !m.registro))) addEventListener("beforeunload", segurar);
  else removeEventListener("beforeunload", segurar);
  for (const avisar of ouvintes) avisar();
}

const assinar = (avisar: () => void) => {
  ouvintes.add(avisar);
  return () => void ouvintes.delete(avisar);
};
export const useCaixa = (conversa: string) => useSyncExternalStore(assinar, () => lerCaixa(conversa), () => VAZIA);

/**
 * Tira da caixa, mostra na conversa na hora e manda. Uma por vez, na ordem em que saíram
 * da caixa. Se uma não for, ela e os textos que esperavam atrás voltam para a caixa, na ordem.
 */
export function mandar(conversa: string, m: { texto: string; modo: Modo; audio?: string }, ir: () => Promise<Resultado>, refazer: () => void) {
  const id = ++total;
  const ia = m.modo === "ia";
  mudarCaixa(conversa, {
    ...(m.audio ? {} : { texto: "", modo: "escrever" }),
    erro: null,
    saindo: [...lerCaixa(conversa).saindo, { id, em: new Date(), audio: m.audio, ia, texto: ia ? "_A IA está escrevendo a mensagem…_" : m.texto }],
  });
  const vez = (filas.get(conversa) ?? Promise.resolve()).then(async () => {
    // A da frente não foi e esta já voltou para a caixa.
    if (!lerCaixa(conversa).saindo.some((x) => x.id === id)) return;
    const r = await ir().catch(() => null);
    const c = lerCaixa(conversa);
    if (r?.ok) {
      const { registro, texto } = (r.dados ?? {}) as { registro?: string; texto?: string };
      mudarCaixa(conversa, { saindo: registro ? c.saindo.map((x) => (x.id === id ? { ...x, registro, texto: texto ?? x.texto } : x)) : c.saindo.filter((x) => x.id !== id) });
      return refazer();
    }
    const atras = ia ? [] : c.saindo.filter((x) => x.id > id && !x.ia && !x.audio);
    const volta = [m.texto, ...atras.map((x) => x.texto)].filter(Boolean).join("\n");
    // Se você já escreve outra coisa de outro tipo, o texto não se mistura: vai junto no aviso.
    const cabe = !volta || !c.texto.trim() || c.modo === m.modo;
    const motivo = !r?.mensagem ? SEM_RESPOSTA : m.audio ? `O áudio não saiu. ${r.mensagem}` : r.mensagem;
    mudarCaixa(conversa, {
      saindo: c.saindo.filter((x) => x.id !== id && !atras.includes(x)),
      ...(volta && cabe ? { modo: m.modo, texto: c.texto.trim() ? `${volta}\n${c.texto}` : volta } : {}),
      erro: {
        texto: cabe ? motivo : `${motivo} O texto era: "${volta}"`,
        listaNegra: cabe && r?.dados?.listaNegra === true,
        repetir: m.audio ? () => mandar(conversa, m, ir, refazer) : undefined,
      },
    });
  });
  filas.set(conversa, vez);
}

/** A conversa já mostra estes registros: o que estava a caminho com eles pode sair de cena. */
export function chegaram(conversa: string, registros: string[]) {
  const { saindo } = lerCaixa(conversa);
  const ficam = saindo.filter((x) => !x.registro || !registros.includes(x.registro));
  if (ficam.length === saindo.length) return;
  for (const x of saindo) if (x.audio && !ficam.includes(x)) URL.revokeObjectURL(x.audio);
  mudarCaixa(conversa, { saindo: ficam });
}
