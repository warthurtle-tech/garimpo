"use client";

import { ChevronDownIcon } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type ReactNode } from "react";

import { Fechavel } from "@/components/cliente";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const CELULAR = "(max-width: 639.98px)";
const ouvirCelular = (avisar: () => void) => {
  const m = window.matchMedia(CELULAR);
  m.addEventListener("change", avisar);
  return () => m.removeEventListener("change", avisar);
};

/** O painel em si: ao lado no computador, embaixo no celular. Cada abertura começa com o formulário limpo. */
export function PainelGaveta({
  titulo,
  descricao,
  largura = 480,
  fechar,
  voltarPara,
  children,
}: {
  titulo: string;
  descricao?: ReactNode;
  largura?: number;
  fechar: () => void;
  voltarPara?: ComponentProps<typeof SheetContent>["finalFocus"];
  children: ReactNode;
}) {
  const celular = useSyncExternalStore(
    ouvirCelular,
    () => window.matchMedia(CELULAR).matches,
    () => false,
  );
  return (
    <SheetContent
      side={celular ? "bottom" : "right"}
      finalFocus={voltarPara}
      style={{ "--largura": `${largura}px` } as CSSProperties}
      className="gap-0 data-[side=right]:w-[min(var(--largura),calc(100vw-3rem))] data-[side=right]:sm:max-w-none"
    >
      <SheetHeader className="gap-0.5 border-b pr-14 sm:px-5">
        <SheetTitle className="text-base wrap-anywhere">{titulo}</SheetTitle>
        {descricao && <SheetDescription>{descricao}</SheetDescription>}
      </SheetHeader>
      <div className="rolagem min-h-0 flex-1 p-4 sm:p-5">
        <Fechavel.Provider value={fechar}>{children}</Fechavel.Provider>
      </div>
    </SheetContent>
  );
}

/** Gaveta: o formulário fica atrás de um botão. Salvar ou clicar fora fecha. */
export function Gaveta({
  rotulo,
  nome,
  titulo,
  descricao,
  largura,
  children,
  ...botao
}: Omit<ComponentProps<typeof Button>, "children" | "onClick"> & {
  rotulo: ReactNode;
  /** Nome do botão para quem usa leitor de tela (quando ele é só um ícone ou uma sigla). */
  nome?: string;
  titulo: string;
  descricao?: ReactNode;
  largura?: number;
  children: ReactNode;
}) {
  const [aberta, setAberta] = useState(false);
  const fechar = useCallback(() => setAberta(false), []);
  return (
    <Sheet open={aberta} onOpenChange={setAberta}>
      <SheetTrigger render={<Button aria-label={nome} title={nome} {...botao} />}>{rotulo}</SheetTrigger>
      <PainelGaveta titulo={titulo} descricao={descricao} largura={largura} fechar={fechar}>
        {children}
      </PainelGaveta>
    </Sheet>
  );
}

/**
 * Linha que abre no lugar: mostra como está e, no clique, os campos. Sozinha é um
 * cartão; com `dentro`, é uma linha de uma `Lista`. Fechar não perde o que foi digitado.
 */
export function Expansivel({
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
  /** À esquerda: o logo de um provedor, por exemplo. */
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

  const linha = (
    <Collapsible open={aberto} onOpenChange={setAberto} id={ancora} role={dentro ? "listitem" : undefined} className="scroll-mt-20">
      <div className="flex items-center transition-colors hover:bg-muted">
        <Item variant="row" render={<CollapsibleTrigger />} className={cn("flex-1 text-left", controle && "pr-3 sm:pr-3")}>
          {marca && <ItemMedia>{marca}</ItemMedia>}
          <ItemContent>
            <ItemTitle>
              {titulo}
              {selo}
            </ItemTitle>
            {resumo && <ItemDescription className={cn(!dentro && "line-clamp-2")}>{resumo}</ItemDescription>}
          </ItemContent>
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            <span className="max-sm:sr-only">{aberto ? "Fechar" : acao}</span>
            <ChevronDownIcon className={cn("size-4 transition-transform duration-200 ease-curva", aberto && "rotate-180")} aria-hidden />
          </span>
        </Item>
        {controle && <div className="flex shrink-0 items-center pr-4 sm:pr-5">{controle}</div>}
      </div>
      <CollapsibleContent keepMounted className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-curva data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
        <div className="px-4 pt-2 pb-5 sm:px-5">
          <Fechavel.Provider value={() => setAberto(false)}>{children}</Fechavel.Provider>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
  return dentro ? linha : <Card className="gap-0 py-0">{linha}</Card>;
}

/**
 * O que quase ninguém precisa ver, atrás de um botão: o resto de uma lista comprida, um
 * campo avançado. Sem `fechar`, o botão some depois de abrir.
 */
export function Recolhido({
  abrir,
  fechar,
  rente = false,
  manter = false,
  children,
}: {
  abrir: string;
  fechar?: string;
  /** Numa lista de borda a borda. */
  rente?: boolean;
  /** Tem campo de formulário dentro: fechado, ele continua na página e vai junto no envio. */
  manter?: boolean;
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <Collapsible open={aberto} onOpenChange={setAberto} className={cn("flex flex-col", rente ? "border-t" : "gap-4")}>
      {(!aberto || fechar) && (
        <CollapsibleTrigger render={<Button variant="ghost" size="sm" className={cn("w-auto self-start text-muted-foreground", rente ? "m-1.5 sm:mx-2.5" : "-ml-2.5")} />}>{aberto ? fechar : abrir}</CollapsibleTrigger>
      )}
      <CollapsibleContent keepMounted={manter}>{children}</CollapsibleContent>
    </Collapsible>
  );
}
