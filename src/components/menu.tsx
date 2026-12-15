"use client";

import { LogOut, Menu as IconeMenu, MessagesSquare, PanelLeft, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { abrirModal } from "@/components/cliente";
import { Icone, type NomeIcone } from "@/components/icones";
import { Marca } from "@/components/marca";
import { BotaoTema } from "@/components/tema";

type Item = { href: string; nome: string; icone: NomeIcone; conta?: number; aviso?: string };
export type Grupo = { nome?: string; itens: Item[] };

/** Recolhido: só os ícones. A escolha fica no navegador e o script do <head> aplica antes de pintar. */
function useRecolhido() {
  const [recolhido, setRecolhido] = useState(false);
  useEffect(() => setRecolhido(document.documentElement.dataset.menu === "recolhido"), []);
  const alternar = useCallback(() => {
    const novo = document.documentElement.dataset.menu === "recolhido" ? "aberto" : "recolhido";
    document.documentElement.dataset.menu = novo;
    setRecolhido(novo === "recolhido");
    try {
      localStorage.setItem("garimpo:menu", novo);
    } catch {
      /* sem armazenamento */
    }
  }, []);
  return [recolhido, alternar] as const;
}

export function Menu({ nomeSistema, usuario, grupos, naoLidas, sair }: { nomeSistema: string; usuario: string; grupos: Grupo[]; naoLidas: number; sair: () => Promise<void> }) {
  const caminho = usePathname();
  const [recolhido, alternar] = useRecolhido();
  const movel = useRef<HTMLDialogElement>(null);
  useEffect(() => movel.current?.close(), [caminho]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        alternar();
      }
    };
    // Faixa que rola de lado: o navegador não traz para a vista o item que já aparece pela metade.
    const foco = (e: FocusEvent) => {
      const alvo = e.target as HTMLElement;
      if (alvo.closest?.(".abas,[data-faixa]") && alvo.matches(":focus-visible")) alvo.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    window.addEventListener("keydown", tecla);
    document.addEventListener("focusin", foco);
    return () => {
      window.removeEventListener("keydown", tecla);
      document.removeEventListener("focusin", foco);
    };
  }, [alternar]);

  const rodape = (
    <div className="flex shrink-0 items-center gap-1 border-t border-linha p-2 pl-4 [[data-menu=recolhido]_.menu-lateral_&]:flex-col [[data-menu=recolhido]_.menu-lateral_&]:pl-2">
      <span className="so-aberto min-w-0 flex-1 truncate text-[14px] text-tinta-2">{usuario}</span>
      <BotaoTema />
      <form action={sair}>
        <button className="btn btn-fantasma btn-sm btn-icone" aria-label="Sair" title="Sair">
          <LogOut className="h-4 w-4" strokeWidth={1.8} />
        </button>
      </form>
    </div>
  );

  return (
    <>
      <aside className="menu-lateral fixed inset-y-0 left-0 z-30 hidden w-[var(--menu)] flex-col border-r border-linha lg:flex" aria-label="Menu">
        <div className="flex h-14 shrink-0 items-center gap-2.5 px-3 [[data-menu=recolhido]_&]:justify-center">
          <Link href="/" className="so-aberto flex min-w-0 flex-1 items-center gap-2.5 rounded-md pl-1.5">
            <Marca tamanho={26} />
            <span className="truncate text-[15px] font-semibold">{nomeSistema}</span>
          </Link>
          <button onClick={alternar} className="btn btn-fantasma btn-sm btn-icone" aria-label={recolhido ? "Abrir o menu" : "Recolher o menu"} aria-expanded={!recolhido} title={`${recolhido ? "Abrir" : "Recolher"} o menu (Ctrl+B)`}>
            <PanelLeft className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
        <Navegacao grupos={grupos} caminho={caminho} recolhido={recolhido} />
        {rodape}
      </aside>

      <div className="barra-celular sticky top-0 z-30 flex items-center gap-1 border-b border-linha bg-fundo px-2 pt-[env(safe-area-inset-top,0px)] lg:hidden">
        <button className="btn btn-fantasma btn-icone" onClick={() => abrirModal(movel.current)} aria-haspopup="dialog" aria-label="Abrir o menu">
          <IconeMenu className="h-5 w-5" strokeWidth={1.8} />
        </button>
        <Link href="/" className="flex h-14 min-w-0 flex-1 items-center gap-2 text-[15px] font-semibold">
          <Marca tamanho={24} />
          <span className="truncate">{nomeSistema}</span>
        </Link>
        <Link href="/conversas" className="btn btn-fantasma btn-icone relative" aria-label={naoLidas ? `Conversas, ${naoLidas} esperando resposta` : "Conversas"}>
          <MessagesSquare className="h-5 w-5" strokeWidth={1.8} />
          {naoLidas > 0 && <Conta n={naoLidas} className="absolute right-0 top-0.5" />}
        </Link>
      </div>

      <dialog ref={movel} className="gaveta gaveta-menu lg:hidden" aria-label="Menu" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div className="flex h-14 shrink-0 items-center gap-2 pl-4 pr-2">
          <Marca tamanho={26} />
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{nomeSistema}</span>
          <button type="button" className="btn btn-fantasma btn-icone" onClick={() => movel.current?.close()} aria-label="Fechar o menu">
            <X className="h-5 w-5" strokeWidth={1.8} />
          </button>
        </div>
        {/* Tocar na tela em que já está também fecha. */}
        <div className="flex min-h-0 flex-1 flex-col" onClick={(e) => (e.target as HTMLElement).closest("a") && movel.current?.close()}>
          <Navegacao grupos={grupos} caminho={caminho} />
        </div>
        {rodape}
      </dialog>
    </>
  );
}

function Conta({ n, className = "" }: { n: number; className?: string }) {
  return <span className={`num grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-acao px-1 text-[11px] font-medium text-acao-texto ${className}`}>{n > 99 ? "99+" : n}</span>;
}

/** O item clicado acende na hora, sem esperar a tela carregar. Recolhido, o nome aparece ao lado do ícone. */
function Navegacao({ grupos, caminho, recolhido = false }: { grupos: Grupo[]; caminho: string; recolhido?: boolean }) {
  const [indo, setIndo] = useState<string | null>(null);
  const [etiqueta, setEtiqueta] = useState<{ nome: string; top: number; left: number } | null>(null);
  useEffect(() => setIndo(null), [caminho]);
  const daqui = (href: string) => (href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(`${href}/`));
  return (
    <nav className="rolagem min-h-0 flex-1 px-2 pb-3" aria-label="Seções" onScroll={() => setEtiqueta(null)}>
      {grupos.map((g, n) => (
        <div key={g.nome ?? n} className={n ? "mt-4 [@media(max-height:760px)]:mt-2" : ""}>
          {g.nome && <p className="so-aberto px-2.5 pb-1 text-[13px] text-tinta-3">{g.nome}</p>}
          {n > 0 && <span aria-hidden className="so-recolhido mx-auto mb-2 block h-px w-6 bg-linha-forte" />}
          <ul className="flex flex-col gap-px">
            {g.itens.map((i) => {
              const aqui = daqui(i.href);
              const aceso = indo ? indo === i.href : aqui;
              const mostrar = recolhido
                ? (e: React.SyntheticEvent<HTMLElement>) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setEtiqueta({ nome: i.nome, top: r.top + r.height / 2, left: r.right + 10 });
                  }
                : undefined;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onNavigate={() => setIndo(i.href)}
                    onMouseEnter={mostrar}
                    onFocus={mostrar}
                    onMouseLeave={() => setEtiqueta(null)}
                    onBlur={() => setEtiqueta(null)}
                    aria-current={aqui ? "page" : undefined}
                    className={`menu-item relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[14px] active:bg-realce pointer-coarse:h-11 [@media(max-height:760px)_and_(pointer:fine)]:h-8 ${aceso ? "bg-realce font-medium text-tinta" : "text-tinta-2 hover:bg-rebaixo hover:text-tinta"}`}
                  >
                    <Icone nome={i.icone} className={`h-[18px] w-[18px] shrink-0 ${aceso ? "" : "text-tinta-3"}`} strokeWidth={1.7} />
                    <span className="so-aberto min-w-0 flex-1 truncate">{i.nome}</span>
                    <span className="so-recolhido sr-only">{i.nome}</span>
                    {i.aviso && (
                      <span className="flex items-center [[data-menu=recolhido]_.menu-lateral_&]:absolute [[data-menu=recolhido]_.menu-lateral_&]:right-1.5 [[data-menu=recolhido]_.menu-lateral_&]:top-1.5" title={i.aviso}>
                        <span className="ponto bg-alerta" />
                        <span className="sr-only">{i.aviso}</span>
                      </span>
                    )}
                    {!!i.conta && (
                      <>
                        <Conta n={i.conta} className="[[data-menu=recolhido]_.menu-lateral_&]:absolute [[data-menu=recolhido]_.menu-lateral_&]:right-0.5 [[data-menu=recolhido]_.menu-lateral_&]:top-0" />
                        <span className="sr-only">esperando resposta</span>
                      </>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {recolhido && etiqueta && (
        <span aria-hidden className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-acao px-2 py-1 text-[13px] text-acao-texto" style={{ top: etiqueta.top, left: etiqueta.left }}>
          {etiqueta.nome}
        </span>
      )}
    </nav>
  );
}
