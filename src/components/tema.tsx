"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

import { BotaoIcone } from "@/components/botao-icone";

export type Tema = "claro" | "escuro";

/** Cor da barra do navegador no celular: a mesma do fundo da tela. */
const COR_BARRA: Record<Tema, string> = { claro: "#f7f8f9", escuro: "#0e1013" };
const CHAVE = "garimpo:tema";

/** Tema que está valendo agora (a classe .dark no <html>, posta antes da primeira pintura). */
export function temaAtual(): Tema {
  return document.documentElement.classList.contains("dark") ? "escuro" : "claro";
}

/** O tema escolhido no botão; sem escolha, o do sistema. */
function temaCerto(): Tema {
  try {
    const t = localStorage.getItem(CHAVE);
    if (t === "claro" || t === "escuro") return t;
  } catch {
    /* sem armazenamento */
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

function pintar(t: Tema) {
  document.documentElement.classList.toggle("dark", t === "escuro");
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", COR_BARRA[t]));
  window.dispatchEvent(new Event(CHAVE));
}

/**
 * Troca o tema sem piscar: desliga as transições de cor (senão cada elemento muda num ritmo)
 * e, onde o navegador deixa, faz um fade único da tela inteira.
 */
export function aplicarTema(t: Tema) {
  const raiz = document.documentElement;
  const trocar = () => {
    try {
      localStorage.setItem(CHAVE, t);
    } catch {
      /* sem armazenamento */
    }
    pintar(t);
  };
  raiz.classList.add("sem-transicao");
  const doc = document as Document & { startViewTransition?: (f: () => void) => { finished: Promise<void> } };
  const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fim = () => requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.remove("sem-transicao")));
  if (doc.startViewTransition && !reduzir) doc.startViewTransition(trocar).finished.finally(fim);
  else {
    trocar();
    fim();
  }
}

const assinar = (avisar: () => void) => {
  window.addEventListener(CHAVE, avisar);
  return () => window.removeEventListener(CHAVE, avisar);
};

/** Acompanha o tema (troca pelo botão, por outra aba ou pelo sistema). */
export function useTema(): Tema {
  return useSyncExternalStore(assinar, temaAtual, () => "claro");
}

/** Segue o sistema enquanto ninguém escolheu, a escolha feita em outra aba, e pinta a barra do navegador. */
export function SegueTema() {
  useEffect(() => {
    const ver = () => pintar(temaCerto());
    ver();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", ver);
    window.addEventListener("storage", ver);
    return () => {
      mq.removeEventListener("change", ver);
      window.removeEventListener("storage", ver);
    };
  }, []);
  return null;
}

/** Claro ou escuro num botão só: o ícone mostra para onde ele leva. */
export function BotaoTema() {
  const outro: Tema = useTema() === "escuro" ? "claro" : "escuro";
  return (
    <BotaoIcone nome={`Usar tema ${outro}`} size="icon-sm" onClick={() => aplicarTema(outro)}>
      <MoonIcon className="dark:hidden" />
      <SunIcon className="hidden dark:block" />
    </BotaoIcone>
  );
}
