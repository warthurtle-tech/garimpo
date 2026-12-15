import { redirect } from "next/navigation";

import { Menu, type Grupo } from "@/components/menu";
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
  const [geral, resumo, esperando] = await Promise.all([configGeral(), resumoIntegracoes(), conversasEsperando()]);
  const naoLidas = esperando.length;
  // Na ordem do trabalho: o dia a dia em cima, o que se configura uma vez embaixo.
  const grupos: Grupo[] = [
    {
      itens: [
        { href: "/", nome: "Visão geral", icone: "visao" },
        { href: "/conversas", nome: "Conversas", conta: naoLidas, icone: "conversas" },
        { href: "/esteira", nome: "Esteira", icone: "esteira" },
      ],
    },
    {
      nome: "Achar clientes",
      itens: [
        { href: "/rastro", nome: "Rastro", icone: "rastro" },
        { href: "/oportunidades", nome: "Oportunidades", icone: "alvo" },
      ],
    },
    {
      nome: "Sites",
      itens: [
        { href: "/previas", nome: "Prévias e modelos", icone: "previas" },
        { href: "/rastreamento", nome: "Visitas", icone: "cursor" },
      ],
    },
    {
      nome: "Dinheiro",
      itens: [
        { href: "/cobrancas", nome: "Cobranças", icone: "cobrancas" },
        { href: "/custos", nome: "Custos", icone: "dinheiro" },
      ],
    },
    {
      nome: "Ajustes",
      itens: [
        { href: "/bot", nome: "Bot", icone: "robo" },
        { href: "/travas", nome: "Travas", icone: "escudo" },
        { href: "/lista-negra", nome: "Lista negra", icone: "lista" },
        { href: "/conexoes", nome: "Conexões", icone: "conexoes", aviso: resumo.whatsapp?.ativo ? undefined : "WhatsApp desligado" },
        { href: "/conta", nome: "Conta", icone: "conta" },
        { href: "/chaves", nome: "API e chaves", icone: "chaves" },
        { href: "/skills", nome: "Skills dos agentes", icone: "skills" },
        { href: "/obrigado", nome: "Obrigado e novidades", icone: "estrela" },
        { href: "/pedagio", nome: "Pedágio", icone: "pedagio" },
      ],
    },
  ];
  const noMenu = grupos.map((g) => ({ ...g, itens: g.itens.filter((i) => !FORA_DO_MENU.some((f) => f.href === i.href)) })).filter((g) => g.itens.length);
  return (
    <>
      <a href="#conteudo" className="btn btn-acao fixed left-3 top-3 z-50 -translate-y-20 focus:translate-y-0">
        Pular para o conteúdo
      </a>
      <Menu nomeSistema={geral.nomeSistema} usuario={usuario.nome} grupos={noMenu} naoLidas={naoLidas} sair={sair} />
      <div className="conteudo-painel">
        <main id="conteudo" className="pagina">
          {children}
        </main>
      </div>
    </>
  );
}
