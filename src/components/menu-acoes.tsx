"use client";

import { useId, useRef, type ReactNode } from "react";

/**
 * Menu de ações que abre junto do botão, para o lado em que cabe. É um popover
 * nativo: clicar fora ou apertar Esc fecha e o foco volta para o botão.
 */
export function MenuAcoes({ rotulo, nome, botao = "btn btn-linha btn-icone", children, desligado = false }: { rotulo: ReactNode; nome: string; botao?: string; children: ReactNode; desligado?: boolean }) {
  const id = useId();
  const gatilho = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  return (
    <>
      <button ref={gatilho} type="button" popoverTarget={id} className={botao} aria-label={nome} title={nome} disabled={desligado}>
        {rotulo}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        className="suspenso"
        onClick={(e) => (e.target as HTMLElement).closest("button,a") && menu.current?.hidePopover()}
        onBeforeToggle={(e) => {
          if (e.newState !== "open" || !gatilho.current) return;
          const b = gatilho.current.getBoundingClientRect();
          const largura = document.documentElement.clientWidth;
          const paraCima = b.top + b.height / 2 > window.innerHeight / 2;
          const paraEsquerda = b.left + b.width / 2 > largura / 2;
          const m = e.currentTarget.style;
          m.top = paraCima ? "auto" : `${b.bottom + 6}px`;
          m.bottom = paraCima ? `${window.innerHeight - b.top + 6}px` : "auto";
          m.left = paraEsquerda ? "auto" : `${Math.max(8, b.left)}px`;
          m.right = paraEsquerda ? `${Math.max(8, largura - b.right)}px` : "auto";
          m.setProperty("--origem", `${paraCima ? "bottom" : "top"} ${paraEsquerda ? "right" : "left"}`);
        }}
      >
        {children}
      </div>
    </>
  );
}
