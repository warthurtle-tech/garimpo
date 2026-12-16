import { BotIcon, BrainIcon, CircleDollarSignIcon, GaugeIcon, KanbanIcon, KeyRoundIcon, LayoutTemplateIcon, MessagesSquareIcon, MousePointerClickIcon, PlugIcon, RadarIcon, Settings2Icon, ShieldBanIcon, ShieldIcon, StarIcon, TargetIcon, TicketIcon, WalletIcon } from "lucide-react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { BarraCelular, Menu, type Grupo } from "@/components/menu";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { configGeral, resumoIntegracoes } from "@/lib/config";
import { FORA_DO_MENU } from "@/lib/fora-do-menu";
import { conversasEsperando } from "@/lib/pendencias";
import { exigirUsuario, fecharSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

async function sair() {
  "use server";
  await fecharSessao();
  redirect("/entrar");
}

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  const [geral, resumo, esperando, biscoitos] = await Promise.all([configGeral(), resumoIntegracoes(), conversasEsperando(), cookies()]);
  const naoLidas = esperando.length;
  // Na ordem do trabalho: o dia a dia em cima, o que se configura uma vez embaixo.
  const grupos: Grupo[] = [
    {
      itens: [
        { href: "/", nome: "Visão geral", icone: <GaugeIcon /> },
        { href: "/conversas", nome: "Conversas", conta: naoLidas, icone: <MessagesSquareIcon /> },
        { href: "/esteira", nome: "Esteira", icone: <KanbanIcon /> },
      ],
    },
    {
      nome: "Achar clientes",
      itens: [
        { href: "/rastro", nome: "Rastro", icone: <RadarIcon /> },
        { href: "/oportunidades", nome: "Oportunidades", icone: <TargetIcon /> },
      ],
    },
    {
      nome: "Sites",
      itens: [
        { href: "/previas", nome: "Prévias e modelos", icone: <LayoutTemplateIcon /> },
        { href: "/rastreamento", nome: "Visitas", icone: <MousePointerClickIcon /> },
      ],
    },
    {
      nome: "Dinheiro",
      itens: [
        { href: "/cobrancas", nome: "Cobranças", icone: <WalletIcon /> },
        { href: "/custos", nome: "Custos", icone: <CircleDollarSignIcon /> },
      ],
    },
    {
      nome: "Ajustes",
      itens: [
        { href: "/bot", nome: "Bot", icone: <BotIcon /> },
        { href: "/travas", nome: "Travas", icone: <ShieldIcon /> },
        { href: "/lista-negra", nome: "Lista negra", icone: <ShieldBanIcon /> },
        { href: "/conexoes", nome: "Conexões", icone: <PlugIcon />, aviso: resumo.whatsapp?.ativo ? undefined : "WhatsApp desligado" },
        { href: "/conta", nome: "Conta", icone: <Settings2Icon /> },
        { href: "/chaves", nome: "API e chaves", icone: <KeyRoundIcon /> },
        { href: "/skills", nome: "Skills", icone: <BrainIcon /> },
        { href: "/obrigado", nome: "Obrigado e novidades", icone: <StarIcon /> },
        { href: "/pedagio", nome: "Pedágio", icone: <TicketIcon /> },
      ],
    },
  ];
  const noMenu = grupos.map((g) => ({ ...g, itens: g.itens.filter((i) => !FORA_DO_MENU.some((f) => f.href === i.href)) })).filter((g) => g.itens.length);
  return (
    <SidebarProvider defaultOpen={biscoitos.get("sidebar_state")?.value !== "false"}>
      <Button className="fixed top-3 left-3 z-50 -translate-y-20 focus:translate-y-0" nativeButton={false} render={<a href="#conteudo" />}>
        Pular para o conteúdo
      </Button>
      <Menu nomeSistema={geral.nomeSistema} usuario={usuario.nome} grupos={noMenu} sair={sair} />
      {/* data-cheia: a tela toda é da página e cada parte rola por dentro. data-cheia-lg: só no computador. */}
      <SidebarInset className="min-w-0 has-data-cheia:h-dvh lg:has-data-cheia-lg:h-dvh">
        <BarraCelular nomeSistema={geral.nomeSistema} naoLidas={naoLidas} />
        <div
          id="conteudo"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1160px] px-4 pt-6 pb-[calc(--spacing(24)+env(safe-area-inset-bottom))] outline-none has-data-cheia:min-h-0 has-data-cheia:max-w-none has-data-cheia:flex-1 has-data-cheia:p-0 sm:px-8 lg:px-10 lg:pt-7 lg:pb-20 lg:has-data-cheia-lg:min-h-0 lg:has-data-cheia-lg:max-w-none lg:has-data-cheia-lg:flex-1 lg:has-data-cheia-lg:px-0 lg:has-data-cheia-lg:pb-0"
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
