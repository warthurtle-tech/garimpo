"use client";

import { ChevronDown, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { abrirModal, Fechavel } from "@/components/cliente";
import { Icone, type NomeIcone } from "@/components/icones";

/**
 * Gaveta: o formulário fica atrás de um botão e abre num painel lateral
 * (embaixo, no celular). É um <dialog>: o navegador prende o foco, fecha no Esc
 * e devolve o foco ao botão. Salvar ou clicar fora também fecha.
 */
export function Gaveta({
  rotulo,
  icone = "mais",
  titulo,
  descricao,
  children,
  botao = "btn btn-acao",
  largura = 480,
  nome,
}: {
  rotulo: ReactNode;
  icone?: NomeIcone | null;
  titulo: string;
  descricao?: ReactNode;
  children: ReactNode;
  botao?: string;
  largura?: number;
  /** Nome do botão para quem usa leitor de tela (quando ele é só um ícone). */
  nome?: string;
}) {
  // Só entra na página no primeiro uso; cada abertura começa com o formulário limpo.
  const [vez, setVez] = useState(0);
  const [aberta, setAberta] = useState(false);
  const id = useId();
  const janela = useRef<HTMLDialogElement>(null);
  const corpo = useRef<HTMLDivElement>(null);
  const apertouFora = useRef(false);

  const fechar = useCallback(() => janela.current?.close(), []);
  const abrir = () => {
    const d = janela.current;
    // Reaberta no meio da saída: volta de onde está, com o que já tinha.
    if (!d || getComputedStyle(d).display === "none") setVez((v) => v + 1);
    setAberta(true);
  };
  useEffect(() => {
    if (!aberta) return;
    abrirModal(janela.current);
    // No toque, focar o campo abriria o teclado por cima do formulário.
    if (window.matchMedia("(pointer: fine)").matches) corpo.current?.querySelector<HTMLElement>("input:not([type=hidden]),textarea,select")?.focus({ preventScroll: true });
    else janela.current?.focus({ preventScroll: true });
  }, [aberta]);

  return (
    <>
      <button type="button" className={botao} onClick={abrir} aria-haspopup="dialog" aria-label={nome} title={nome}>
        {icone && <Icone nome={icone} className="h-4 w-4" />}
        {rotulo}
      </button>
      {vez > 0 &&
        createPortal(
          <dialog
            ref={janela}
            id={id}
            tabIndex={-1}
            aria-labelledby={`${id}-t`}
            className="gaveta outline-none"
            style={{ ["--largura" as string]: `${largura}px` }}
            onClose={(e) => e.target === e.currentTarget && setAberta(false)}
            onPointerDown={(e) => (apertouFora.current = e.target === e.currentTarget)}
            onClick={(e) => e.target === e.currentTarget && apertouFora.current && fechar()}
          >
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-linha py-3 pl-5 pr-3">
              <div className="min-w-0 py-1">
                <h2 id={`${id}-t`} className="text-[17px] leading-7 [overflow-wrap:anywhere]">
                  {titulo}
                </h2>
                {descricao && <p className="text-[14px] text-tinta-3">{descricao}</p>}
              </div>
              <button type="button" onClick={fechar} className="btn btn-fantasma btn-icone" aria-label="Fechar">
                <X className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </button>
            </header>
            <div ref={corpo} key={vez} className="rolagem min-h-0 flex-1 px-5 py-5">
              <Fechavel.Provider value={fechar}>{children}</Fechavel.Provider>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}

/**
 * Linha que abre no lugar: mostra como está e, no clique, os campos.
 * Sozinha é um cartão; com `dentro`, é uma linha de um grupo (`caixa lista`).
 */
export function Expansivel({
  icone,
  marca,
  titulo,
  selo,
  resumo,
  children,
  aberto: abertoInicial = false,
  acao = "Editar",
  ancora,
  dentro = false,
  controle,
}: {
  icone?: NomeIcone;
  /** No lugar do ícone: o logo de um provedor, por exemplo. */
  marca?: ReactNode;
  titulo: ReactNode;
  /** Ao lado do título: "Em uso", por exemplo. */
  selo?: ReactNode;
  resumo?: ReactNode;
  children: ReactNode;
  aberto?: boolean;
  acao?: string;
  /** Nome no endereço: um link para #ancora já chega com a linha aberta. */
  ancora?: string;
  dentro?: boolean;
  /** À direita, fora do botão que abre: um interruptor, por exemplo. */
  controle?: ReactNode;
}) {
  const [aberto, setAberto] = useState(abertoInicial);
  const id = useId();
  useEffect(() => {
    if (!ancora) return;
    const ver = () => {
      if (window.location.hash !== `#${ancora}`) return;
      setAberto(true);
      // O navegador rolou com a linha ainda fechada: depois de abrir, vai até ela de novo.
      requestAnimationFrame(() => document.getElementById(ancora)?.scrollIntoView());
    };
    ver();
    window.addEventListener("hashchange", ver);
    return () => window.removeEventListener("hashchange", ver);
  }, [ancora]);
  return (
    <section id={ancora} className={dentro ? "scroll-mt-20" : "caixa scroll-mt-20"}>
      <div className={`flex items-center ${controle ? "linha-clicavel" : ""}`}>
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          aria-controls={id}
          className={`flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left focus-visible:outline-offset-[-2px] sm:pl-5 ${controle ? "pr-3" : "linha-clicavel pr-4 sm:pr-5"} ${dentro ? "" : "rounded-[11px]"}`}
        >
          {marca ?? (icone && <Icone nome={icone} className="h-[18px] w-[18px] shrink-0 text-tinta-3" />)}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-medium">
              <span className="min-w-0 [overflow-wrap:anywhere]">{titulo}</span>
              {selo}
            </span>
            {resumo && <span className={`text-[13px] text-tinta-3 [overflow-wrap:anywhere] ${dentro ? "block" : "line-clamp-2"}`}>{resumo}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[13px] text-tinta-3">
            <span className="hidden sm:inline">{aberto ? "Fechar" : acao}</span>
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ease-[var(--curva)] ${aberto ? "rotate-180" : ""}`} aria-hidden />
          </span>
        </button>
        {controle && <div className="flex shrink-0 items-center pr-4 sm:pr-5">{controle}</div>}
      </div>
      <div id={id} className="expande" data-aberto={aberto}>
        <div className="min-h-0 overflow-hidden" inert={!aberto}>
          <div className="px-4 pb-5 pt-2 sm:px-5">
            <Fechavel.Provider value={() => setAberto(false)}>{children}</Fechavel.Provider>
          </div>
        </div>
      </div>
    </section>
  );
}
