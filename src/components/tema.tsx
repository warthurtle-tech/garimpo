"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export type Tema = "claro" | "escuro";

/** Cor da barra do navegador no celular: a mesma do fundo da tela. */
const COR_BARRA: Record<Tema, string> = { claro: "#f7f8f9", escuro: "#0e1013" };

/** Tema que está valendo agora: o escolhido ou, sem escolha, o do sistema. */
export function temaAtual(): Tema {
  if (typeof document === "undefined") return "claro";
  const t = document.documentElement.dataset.tema;
  if (t === "claro" || t === "escuro") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

/**
 * Troca o tema sem piscar: desliga as transições de cor (senão cada elemento muda num ritmo)
 * e, onde o navegador deixa, faz um fade único da tela inteira.
 */
export function aplicarTema(t: Tema) {
  const raiz = document.documentElement;
  const trocar = () => {
    raiz.dataset.tema = t;
    try {
      localStorage.setItem("garimpo:tema", t);
    } catch {
      /* sem armazenamento */
    }
    window.dispatchEvent(new CustomEvent("garimpo:tema", { detail: t }));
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

/** Acompanha o tema (troca pelo botão, por outra aba ou pelo sistema). */
export function useTema(): Tema {
  const [tema, setTema] = useState<Tema>("claro");
  useEffect(() => {
    const ler = () => setTema(temaAtual());
    ler();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener("garimpo:tema", ler);
    window.addEventListener("storage", ler);
    mq.addEventListener("change", ler);
    return () => {
      window.removeEventListener("garimpo:tema", ler);
      window.removeEventListener("storage", ler);
      mq.removeEventListener("change", ler);
    };
  }, []);
  return tema;
}

/** Deixa a barra do navegador na cor do tema escolhido (sem isto ela segue só o sistema). */
export function CorDaBarra() {
  useEffect(() => {
    const pintar = () => document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", COR_BARRA[temaAtual()]));
    pintar();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener("garimpo:tema", pintar);
    mq.addEventListener("change", pintar);
    return () => {
      window.removeEventListener("garimpo:tema", pintar);
      mq.removeEventListener("change", pintar);
    };
  }, []);
  return null;
}

/** Claro ou escuro num botão só: o ícone mostra para onde ele leva. */
export function BotaoTema({ className = "btn btn-fantasma btn-sm btn-icone" }: { className?: string }) {
  const tema = useTema();
  const outro: Tema = tema === "escuro" ? "claro" : "escuro";
  const nome = `Usar tema ${outro}`;
  return (
    <button type="button" className={className} onClick={() => aplicarTema(outro)} aria-label={nome} title={nome}>
      {outro === "claro" ? <Sun className="h-4 w-4" strokeWidth={1.8} /> : <Moon className="h-4 w-4" strokeWidth={1.8} />}
    </button>
  );
}
