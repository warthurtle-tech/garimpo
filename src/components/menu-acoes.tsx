"use client";

import { EllipsisIcon } from "lucide-react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ComponentProps, type ReactNode, type RefObject } from "react";

import { JanelaPergunta, SEM_RESPOSTA, type Acao, type Resultado, type TextoPergunta } from "@/components/cliente";
import { PainelGaveta } from "@/components/gaveta";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLinkItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

export type ItemMenu = { rotulo: ReactNode; icone?: ReactNode; desligado?: boolean } & (
  | { href: string; novaAba?: boolean }
  /** Uma server action. Com `confirmar`, pergunta antes. */
  | { acao: Acao; confirmar?: TextoPergunta }
  | { aoEscolher: () => void }
  /** Abre um painel com um formulário. */
  | { gaveta: { titulo: string; descricao?: ReactNode; largura?: number; conteudo: ReactNode } }
);

const vermelho = (i: ItemMenu) => "confirmar" in i && !!i.confirmar && i.confirmar.perigo !== false;

/**
 * O que dá para fazer com o item, atrás de um botão de três pontos. A pergunta e o
 * painel ficam fora do menu: ele fecha no clique e o foco volta para o botão no fim.
 */
export function MenuAcoes({
  nome,
  itens,
  children,
  variant = "outline",
  size = "icon",
  disabled,
  align = "end",
  focarDepois,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick"> & {
  nome: string;
  itens: (ItemMenu | false | null | undefined)[];
  align?: "start" | "center" | "end";
  /** Escolheu um item com `aoEscolher`: o foco vai para cá, em vez de voltar para o botão. */
  focarDepois?: RefObject<HTMLElement | null>;
}) {
  const gatilho = useRef<HTMLButtonElement>(null);
  const escolheu = useRef(false);
  const router = useRouter();
  // Qual item abriu a janela. Fica guardado enquanto ela fecha, para o texto não sumir no meio da saída.
  const [qual, setQual] = useState(-1);
  const [aberta, setAberta] = useState(false);
  const [rodando, iniciar] = useTransition();
  const lista = itens.filter((i): i is ItemMenu => !!i);
  const escolhido = lista[qual];
  const abrir = (n: number) => {
    setQual(n);
    setAberta(true);
  };
  const fechar = () => setAberta(false);

  function fazer(acao: Acao) {
    iniciar(async () => {
      try {
        const r = (await acao()) as Resultado | undefined;
        if (r?.mensagem) toast.add({ title: r.mensagem, type: r.ok ? "success" : "error" });
        router.refresh();
      } catch (e) {
        unstable_rethrow(e);
        toast.add({ title: SEM_RESPOSTA, type: "error" });
      }
    });
  }

  function item(i: ItemMenu, n: number) {
    const miolo = (
      <>
        {i.icone}
        {i.rotulo}
      </>
    );
    if ("href" in i) return <DropdownMenuLinkItem key={n} href={i.href} target={i.novaAba ? "_blank" : undefined} rel={i.novaAba ? "noreferrer" : undefined}>{miolo}</DropdownMenuLinkItem>;
    const ao = "aoEscolher" in i ? () => ((escolheu.current = true), i.aoEscolher()) : "gaveta" in i || i.confirmar ? () => abrir(n) : () => fazer(i.acao);
    return (
      <DropdownMenuItem key={n} disabled={i.desligado} variant={vermelho(i) ? "destructive" : "default"} onClick={ao}>
        {miolo}
      </DropdownMenuItem>
    );
  }

  const comuns = lista.map((i, n) => [i, n] as const).filter(([i]) => !vermelho(i));
  const perigosos = lista.map((i, n) => [i, n] as const).filter(([i]) => vermelho(i));
  return (
    <>
      <DropdownMenu onOpenChange={(abriu) => abriu && (escolheu.current = false)}>
        <DropdownMenuTrigger render={<Button ref={gatilho} variant={variant} size={size} aria-label={nome} title={nome} disabled={disabled || rodando} {...props} />}>
          {rodando ? <Spinner aria-hidden role="presentation" /> : (children ?? <EllipsisIcon />)}
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} finalFocus={focarDepois ? () => (escolheu.current ? focarDepois.current : true) : undefined}>
          {comuns.length > 0 && <DropdownMenuGroup>{comuns.map(([i, n]) => item(i, n))}</DropdownMenuGroup>}
          {comuns.length > 0 && perigosos.length > 0 && <DropdownMenuSeparator />}
          {perigosos.length > 0 && <DropdownMenuGroup>{perigosos.map(([i, n]) => item(i, n))}</DropdownMenuGroup>}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={aberta && !!escolhido && "confirmar" in escolhido} onOpenChange={setAberta}>
        {escolhido && "acao" in escolhido && escolhido.confirmar && <JanelaPergunta {...escolhido.confirmar} acao={escolhido.acao} fechar={fechar} voltarPara={gatilho} />}
      </AlertDialog>
      <Sheet open={aberta && !!escolhido && "gaveta" in escolhido} onOpenChange={setAberta}>
        {escolhido && "gaveta" in escolhido && (
          <PainelGaveta titulo={escolhido.gaveta.titulo} descricao={escolhido.gaveta.descricao} largura={escolhido.gaveta.largura} fechar={fechar} voltarPara={gatilho}>
            {escolhido.gaveta.conteudo}
          </PainelGaveta>
        )}
      </Sheet>
    </>
  );
}
