import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Aviso, BotaoLink, Cabecalho, Lista, Ponto, Secao, Situacao } from "@/components/blocos";
import { Atualizar } from "@/components/cliente";
import { ClonarVoz } from "@/components/clonar-voz";
import { Integracao } from "@/components/integracao";
import { QuemMonta } from "@/components/montador";
import { Item, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { GRUPOS, type GrupoId } from "@/lib/catalogo";
import { enderecoPublico, resumoIntegracoes } from "@/lib/config";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";
import { configSites, lerMontador, soltarParados } from "@/lib/sites/montador";
import { numeroLegivel } from "@/lib/telefone";
import { cn } from "@/lib/utils";
import { vozGratisNoAr } from "@/lib/voz";
import { enderecosWebhook } from "@/lib/webhooks";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const metadata = { title: "Conexões" };

/** Primeiro o que o bot precisa para trabalhar; no fim, o que quase ninguém troca. */
const ORDEM: GrupoId[] = ["whatsapp", "ia", "checkout", "rastro", "publicacao", "instagram", "transcricao", "voz", "email"];
const LISTA = ORDEM.map((id) => GRUPOS.find((x) => x.id === id)!);

export default async function Conexoes({ searchParams }: { searchParams: Promise<{ g?: string; p?: string }> }) {
  await exigirUsuario();
  const { g, p } = await searchParams;
  const aberto = LISTA.find((x) => x.id === g);
  // No monitor a lista fica ao lado e sempre há um grupo aberto; no celular, sem escolha, só a lista.
  const atual = aberto ?? LISTA[0];
  const [resumo, webhooks] = await Promise.all([resumoIntegracoes(), enderecosWebhook()]);
  // Sem serviço de transcrição, o Gemini da IA transcreve (lib/voz).
  const geminiTranscreve = !resumo.transcricao?.ativo && resumo.ia?.ativo === "google";
  const nomeEmUso = (id: GrupoId) => {
    if (id === "transcricao" && geminiTranscreve) return "Gemini, o mesmo da IA";
    const grupo = LISTA.find((x) => x.id === id)!;
    const ligados = id === "rastro" ? grupo.provedores.filter((x) => resumo.rastro?.provedores[x.id]) : grupo.provedores.filter((x) => x.id === resumo[id]?.ativo);
    return ligados.map((x) => x.nome).join(", ") || null;
  };

  return (
    <>
      <div className={cn(aberto && "max-lg:sr-only")}>
        <Cabecalho titulo="Conexões" sub="As chaves ficam cifradas no seu banco. A tela só mostra o final delas." />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[--spacing(65)_minmax(0,--spacing(180))]">
        <nav className={cn("lg:sticky lg:top-5", aberto && "max-lg:hidden")} aria-label="O que conectar">
          <Lista>
            {LISTA.map((x) => {
              const nome = nomeEmUso(x.id);
              return (
                <div key={x.id} role="listitem">
                  <Item
                    variant="row"
                    render={<Link href={`/conexoes?g=${x.id}`} aria-current={x.id === aberto?.id ? "page" : undefined} />}
                    className={cn("py-2.5 sm:px-4", x.id === atual.id && "lg:bg-accent")}
                  >
                    <ItemContent>
                      <ItemTitle>{x.nome}</ItemTitle>
                      <ItemDescription className="flex items-center gap-2">
                        {x.id === "voz" && resumo.voz?.ativo === "local" ? (
                          <Suspense fallback="Conferindo…">
                            <EstadoVozGratis nome={nome!} />
                          </Suspense>
                        ) : (
                          <Estado ok={!!nome} texto={nome ?? "Não ligado"} />
                        )}
                      </ItemDescription>
                    </ItemContent>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground lg:hidden" aria-hidden />
                  </Item>
                </div>
              );
            })}
          </Lista>
        </nav>

        <section className={cn("flex flex-col", !aberto && "max-lg:hidden")} aria-labelledby="grupo">
          <BotaoLink href="/conexoes" variant="ghost" size="sm" className="mb-1 -ml-2.5 self-start text-muted-foreground lg:hidden">
            <ChevronLeftIcon data-icon="inline-start" />
            Conexões
          </BotaoLink>
          <h2 id="grupo" className="text-xl leading-8">
            {atual.nome}
          </h2>
          {atual.id === "ia" ? (
            <div className="mt-3 flex flex-col gap-8">
              <Secao nivel={3} titulo="Conversas no WhatsApp" sub="Precisa de uma IA com chave, que responde a qualquer hora.">
                <Integracao grupoId="ia" resumo={resumo.ia} escolhido={p} webhooks={webhooks} />
              </Secao>
              <Suspense
                fallback={
                  <Lista>
                    <Situacao tom="esperando">Conferindo o montador de sites…</Situacao>
                  </Lista>
                }
              >
                <SitesPelaIa />
              </Suspense>
            </div>
          ) : (
            <>
              <p className="mb-4 max-w-160 text-muted-foreground">
                {atual.pergunta}
                {atual.id === "rastro" && " As fontes que você ligar buscam juntas."}
              </p>
              <div className="flex flex-col gap-4">
                {atual.id === "whatsapp" && resumo.whatsapp?.ativo && (
                  <Lista>
                    <Suspense fallback={<Situacao tom="esperando">Conferindo o WhatsApp…</Situacao>}>
                      <SituacaoWhatsapp />
                    </Suspense>
                  </Lista>
                )}
                {atual.id === "transcricao" && geminiTranscreve && <Aviso>O Gemini que você já usa na IA transcreve os áudios. Ligue um destes só se quiser trocar.</Aviso>}
                {atual.id === "voz" && resumo.voz?.ativo === "local" && (
                  <Suspense fallback={null}>
                    <NotaVozGratis />
                  </Suspense>
                )}
                <Integracao grupoId={atual.id} resumo={resumo[atual.id]} escolhido={p} webhooks={webhooks} />
                {atual.id === "voz" && resumo.voz?.provedores.elevenlabs?.chave?.preenchido && <ClonarVoz />}
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}

const Estado = ({ ok, texto }: { ok: boolean; texto: string }) => (
  <>
    <Ponto tom={ok ? "ok" : "neutro"} />
    <span className="truncate">{texto}</span>
  </>
);

/** Pergunta ao serviço se ele está rodando. Em Suspense: serviço parado demora a responder e não pode segurar a tela. */
async function EstadoVozGratis({ nome }: { nome: string }) {
  const ok = await vozGratisNoAr();
  return <Estado ok={ok} texto={ok ? nome : "Voz grátis, parada"} />;
}

async function NotaVozGratis() {
  if (await vozGratisNoAr()) return null;
  return <Aviso tipo="alerta">O programa da voz grátis está parado. Só faz falta para mandar áudio com voz de computador: o bot conversa por texto.</Aviso>;
}

/** A chave salva não quer dizer que o número está conectado: aqui vale o que o WhatsApp responde agora. */
async function SituacaoWhatsapp() {
  const s = await situacaoWhatsapp();
  if (s.estado === "conectado") return <Situacao tom="ok">{s.numero ? `Conectado: ${numeroLegivel(s.numero)}.` : "Conectado."}</Situacao>;
  if (s.estado === "fora_do_ar") return <Situacao tom="erro">{s.detalhe ?? "O programa do WhatsApp não respondeu."}</Situacao>;
  if (s.estado === "reconectando") return <Situacao tom="alerta">Reconectando. Costuma levar menos de um minuto.</Situacao>;
  return (
    <Situacao
      tom="erro"
      acao={
        <BotaoLink href="/conversas" variant="outline" size="sm">
          Abrir Conversas
        </BotaoLink>
      }
    >
      Desconectado. Leia o QR code com o celular, em Conversas.
    </Situacao>
  );
}

/** Quem monta os sites dos leads: as assinaturas do dono ou a IA com chave. */
async function SitesPelaIa() {
  await soltarParados();
  const [cfg, montador, naFila, endereco] = await Promise.all([configSites(), lerMontador(), db.briefing.count({ where: { siteStatus: "na_fila", siteIa: { not: "api" } } }), enderecoPublico()]);
  return (
    <>
      {cfg.por === "assinaturas" && <Atualizar segundos={10} />}
      <QuemMonta cfg={cfg} montador={montador} naFila={naFila} endereco={endereco} />
    </>
  );
}
