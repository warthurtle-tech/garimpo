"use client";

import { LogOutIcon, MessagesSquareIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { BotaoLink } from "@/components/blocos";
import { BotaoIcone } from "@/components/botao-icone";
import { Marca } from "@/components/marca";
import { BotaoTema } from "@/components/tema";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type Item = { href: string; nome: string; icone: ReactNode; conta?: number; aviso?: string };
export type Grupo = { nome?: string; itens: Item[] };

/** O menu: aberto ou só os ícones no computador (Ctrl+B), gaveta no celular. */
export function Menu({ nomeSistema, usuario, grupos, sair }: { nomeSistema: string; usuario: string; grupos: Grupo[]; sair: () => Promise<void> }) {
  const caminho = usePathname();
  const { open, setOpenMobile } = useSidebar();
  // O item clicado acende na hora, sem esperar a tela carregar.
  const [indo, setIndo] = useState<{ href: string; de: string } | null>(null);
  const alvo = indo?.de === caminho ? indo.href : null;
  const daqui = (href: string) => (href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(`${href}/`));

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 flex-row items-center">
        <Link href="/" onClick={() => setOpenMobile(false)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1 font-semibold group-data-[collapsible=icon]:hidden">
          <Marca tamanho={24} />
          <span className="truncate">{nomeSistema}</span>
        </Link>
        <Tooltip>
          <TooltipTrigger render={<SidebarTrigger />} />
          <TooltipContent side="right">{open ? "Recolher" : "Abrir"} o menu (Ctrl+B)</TooltipContent>
        </Tooltip>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label="Seções">
          {grupos.map((g, n) => (
            <SidebarGroup key={g.nome ?? n} className="py-1.5">
              {g.nome && <SidebarGroupLabel>{g.nome}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {g.itens.map((i) => {
                    const aqui = daqui(i.href);
                    const marca = !!i.conta || !!i.aviso;
                    return (
                      <SidebarMenuItem key={i.href}>
                        <SidebarMenuButton
                          isActive={alvo ? alvo === i.href : aqui}
                          tooltip={i.aviso ? `${i.nome}: ${i.aviso}` : i.nome}
                          render={<Link href={i.href} aria-current={aqui ? "page" : undefined} onNavigate={() => setIndo({ href: i.href, de: caminho })} onClick={() => setOpenMobile(false)} />}
                        >
                          <span className="relative">
                            {i.icone}
                            {/* Recolhido, o número e o aviso viram um ponto no ícone. */}
                            {marca && <span aria-hidden className={cn("absolute -top-1 -right-1 hidden size-2 rounded-full ring-2 ring-sidebar group-data-[collapsible=icon]:block", i.conta ? "bg-primary" : "bg-warning")} />}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{i.nome}</span>
                          {i.aviso && (
                            <span title={i.aviso} className="size-2 rounded-full bg-warning group-data-[collapsible=icon]:hidden">
                              <span className="sr-only">{i.aviso}</span>
                            </span>
                          )}
                          {!!i.conta && <Conta n={i.conta} />}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter className="flex-row items-center gap-1 border-t pb-[max(--spacing(2),env(safe-area-inset-bottom))] group-data-[collapsible=icon]:flex-col">
        <span className="min-w-0 flex-1 truncate px-2 text-sm group-data-[collapsible=icon]:hidden">{usuario}</span>
        <BotaoTema />
        <form action={sair}>
          <BotaoIcone nome="Sair" size="icon-sm" type="submit">
            <LogOutIcon />
          </BotaoIcone>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}

function Conta({ n, className }: { n: number; className?: string }) {
  return (
    <Badge variant="default" className={cn("h-5 min-w-5 px-1.5 tabular-nums group-data-[collapsible=icon]:hidden", className)}>
      {n > 99 ? "99+" : n}
      <span className="sr-only"> esperando resposta</span>
    </Badge>
  );
}

/** O topo no celular. Com uma conversa aberta, dá lugar ao nome do cliente. */
export function BarraCelular({ nomeSistema, naoLidas }: { nomeSistema: string; naoLidas: number }) {
  return (
    <header className="sticky top-0 z-30 flex h-[calc(--spacing(14)+env(safe-area-inset-top))] shrink-0 items-center gap-1 border-b bg-background px-2 pt-[env(safe-area-inset-top)] group-has-data-conversa-aberta/sidebar-wrapper:hidden lg:hidden">
      <SidebarTrigger size="icon" />
      <Link href="/" className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
        <Marca tamanho={24} />
        <span className="truncate">{nomeSistema}</span>
      </Link>
      <BotaoLink href="/conversas" variant="ghost" size="icon" className="relative" aria-label={naoLidas ? `Conversas, ${naoLidas} esperando resposta` : "Conversas"}>
        <MessagesSquareIcon />
        {naoLidas > 0 && <Conta n={naoLidas} className="absolute top-0.5 right-0 h-4.5 min-w-4.5 px-1" />}
      </BotaoLink>
    </header>
  );
}
