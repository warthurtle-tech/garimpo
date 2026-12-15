import Link from "next/link";

import { Atualizar } from "@/components/cliente";
import { Icone, type NomeIcone } from "@/components/icones";
import { ClonarVoz } from "@/components/clonar-voz";
import { Integracao } from "@/components/integracao";
import { QuemMonta } from "@/components/montador";
import { Cabecalho } from "@/components/ui";
import { GRUPOS, type GrupoId } from "@/lib/catalogo";
import { enderecoPublico, resumoIntegracoes } from "@/lib/config";
import { db } from "@/lib/db";
import { configSites, lerMontador, soltarParados } from "@/lib/sites/montador";
import { enderecosWebhook } from "@/lib/webhooks";

export const metadata = { title: "Conexões" };

const ICONE: Record<GrupoId, NomeIcone> = { checkout: "cartao", whatsapp: "mensagem", rastro: "rastro", email: "email", ia: "brilho", transcricao: "conversas", voz: "robo", publicacao: "link", instagram: "previas" };

/** Só no grupo IA: quem monta os sites dos leads. */
async function SitesPelaIa() {
  await soltarParados();
  const [cfg, montador, naFila, endereco] = await Promise.all([configSites(), lerMontador(), db.briefing.count({ where: { siteStatus: "na_fila", siteIa: { not: "api" } } }), enderecoPublico()]);
  return (
    <>
      {cfg.por === "assinaturas" && <Atualizar segundos={10} />}
      <QuemMonta cfg={cfg} montador={montador} naFila={naFila} endereco={endereco} />
      <h2 className="mb-1 mt-10 text-[20px]">IA com chave</h2>
      <p className="mb-4 max-w-[70ch] text-[14px] text-tinta-3">Conversa com os leads no WhatsApp: precisa responder a qualquer hora, então não passa pelas assinaturas.</p>
    </>
  );
}

export default async function Conexoes({ searchParams }: { searchParams: Promise<{ g?: string; p?: string }> }) {
  const { g, p } = await searchParams;
  const grupoId = (GRUPOS.some((x) => x.id === g) ? g : "checkout") as GrupoId;
  const [resumo, webhooks] = await Promise.all([resumoIntegracoes(), enderecosWebhook()]);
  return (
    <>
      <Cabecalho sobre="Sistema" titulo="Conexões" sub="Pagamento, WhatsApp, busca, e-mail, IA, transcrição de áudio e voz: cada um conecta o que quiser. As chaves ficam cifradas no seu banco; a tela só mostra o final delas." />
      <nav className="escalonado mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Grupos">
        {GRUPOS.map((x) => {
          const sel = x.id === grupoId;
          const emUso = resumo[x.id]?.ativo;
          const nomeEmUso = x.provedores.find((pp) => pp.id === emUso)?.nome;
          return (
            <Link
              key={x.id}
              href={`/conexoes?g=${x.id}`}
              aria-current={sel ? "page" : undefined}
              title={`${x.nome}: ${nomeEmUso ?? "não ligado"}`}
              className={`caixa caixa-viva hachura flex min-w-0 flex-col gap-3 p-4 ${sel ? "border-tinta bg-tinta text-fundo hover:border-tinta" : ""}`}
            >
              <span className={`icone-chip h-9 w-9 ${sel ? "bg-white/10 text-fundo" : ""}`}>
                <Icone nome={ICONE[x.id]} className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="display block truncate text-[16px]">{x.nome}</span>
                <span className={`mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] ${sel ? "text-fundo/70" : "text-tinta-3"}`}>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${emUso ? "bg-ok" : "bg-alerta"}`} />
                  <span className="truncate">{nomeEmUso ?? "não ligado"}</span>
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
      {grupoId === "ia" && <SitesPelaIa />}
      <Integracao grupoId={grupoId} resumo={resumo[grupoId]} escolhido={p} hrefDe={(id) => `/conexoes?g=${grupoId}&p=${id}`} webhooks={webhooks} />
      {grupoId === "voz" && (p ?? resumo.voz?.ativo) === "elevenlabs" && (
        <div className="mt-6">
          <ClonarVoz temElevenlabs={!!resumo.voz?.provedores.elevenlabs?.chave?.preenchido} />
        </div>
      )}
    </>
  );
}
