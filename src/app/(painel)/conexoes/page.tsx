import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Atualizar } from "@/components/cliente";
import { ClonarVoz } from "@/components/clonar-voz";
import { Integracao } from "@/components/integracao";
import { QuemMonta } from "@/components/montador";
import { Cabecalho } from "@/components/ui";
import { GRUPOS, type GrupoId } from "@/lib/catalogo";
import { enderecoPublico, resumoIntegracoes } from "@/lib/config";
import { db } from "@/lib/db";
import { configSites, lerMontador, soltarParados } from "@/lib/sites/montador";
import { numeroLegivel } from "@/lib/telefone";
import { vozGratisNoAr } from "@/lib/voz";
import { enderecosWebhook } from "@/lib/webhooks";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const metadata = { title: "Conexões" };

/** Primeiro o que o bot precisa para trabalhar; no fim, o que quase ninguém troca. */
const ORDEM: GrupoId[] = ["whatsapp", "ia", "checkout", "rastro", "publicacao", "instagram", "transcricao", "voz", "email"];
const LISTA = ORDEM.map((id) => GRUPOS.find((x) => x.id === id)!);

export default async function Conexoes({ searchParams }: { searchParams: Promise<{ g?: string; p?: string }> }) {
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
      <div className={aberto ? "max-lg:sr-only" : ""}>
        <Cabecalho titulo="Conexões" sub="As chaves ficam cifradas no seu banco. A tela só mostra o final delas." />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,720px)]">
        <nav className={`caixa lista lg:sticky lg:top-5 ${aberto ? "max-lg:hidden" : ""}`} aria-label="O que conectar">
          {LISTA.map((x) => {
            const nome = nomeEmUso(x.id);
            return (
              <Link
                key={x.id}
                href={`/conexoes?g=${x.id}`}
                aria-current={x.id === aberto?.id ? "page" : undefined}
                className={`linha-clicavel block px-4 py-2.5 focus-visible:outline-offset-[-2px] ${x.id === atual.id ? "lg:bg-realce" : ""}`}
              >
                <span className="block text-[14px] font-medium">{x.nome}</span>
                <span className="flex items-center gap-1.5 text-[13px] text-tinta-3">
                  {x.id === "voz" && resumo.voz?.ativo === "local" ? (
                    <Suspense fallback="Conferindo…">
                      <EstadoVozGratis nome={nome!} />
                    </Suspense>
                  ) : (
                    <Estado ok={!!nome} texto={nome ?? "Não ligado"} />
                  )}
                </span>
              </Link>
            );
          })}
        </nav>

        <section className={aberto ? "" : "max-lg:hidden"} aria-labelledby="grupo">
          <Link href="/conexoes" className="-ml-1 mb-1 inline-flex h-9 items-center gap-1 text-[14px] text-tinta-3 hover:text-tinta lg:hidden">
            <ChevronLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden /> Conexões
          </Link>
          <h2 id="grupo" className="text-[20px] leading-8">
            {atual.nome}
          </h2>
          {atual.id === "ia" ? (
            <>
              <Titulo texto="Conversas no WhatsApp" sub="Precisa de uma IA com chave, que responde a qualquer hora." />
              <Integracao grupoId="ia" resumo={resumo.ia} escolhido={p} webhooks={webhooks} />
              <Suspense fallback={<p className="mt-8 text-[14px] text-tinta-3">Conferindo o montador de sites…</p>}>
                <SitesPelaIa />
              </Suspense>
            </>
          ) : (
            <>
              <p className="mb-4 text-[14px] text-tinta-3">
                {atual.pergunta}
                {atual.id === "rastro" && " As fontes que você ligar buscam juntas."}
              </p>
              {atual.id === "whatsapp" && resumo.whatsapp?.ativo && (
                <Suspense fallback={<Nota>Conferindo o WhatsApp…</Nota>}>
                  <NotaWhatsapp />
                </Suspense>
              )}
              {atual.id === "transcricao" && geminiTranscreve && <Nota>O Gemini que você já usa na IA transcreve os áudios. Ligue um destes só se quiser trocar.</Nota>}
              {atual.id === "voz" && resumo.voz?.ativo === "local" && (
                <Suspense fallback={null}>
                  <NotaVozGratis />
                </Suspense>
              )}
              <Integracao grupoId={atual.id} resumo={resumo[atual.id]} escolhido={p} webhooks={webhooks} />
              {atual.id === "voz" && resumo.voz?.provedores.elevenlabs?.chave?.preenchido && (
                <div className="mt-4">
                  <ClonarVoz />
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

const Titulo = ({ texto, sub }: { texto: string; sub: string }) => (
  <div className="mb-2.5 mt-3">
    <h3 className="text-[15px]">{texto}</h3>
    <p className="text-[13px] text-tinta-3">{sub}</p>
  </div>
);

const Nota = ({ children, cor }: { children: ReactNode; cor?: string }) => (
  <div className="caixa mb-4 flex items-center gap-3 px-4 py-3 text-[14px] text-tinta-2 sm:px-5">
    {cor && <span className={`ponto ${cor}`} aria-hidden />}
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2 [overflow-wrap:anywhere]">{children}</div>
  </div>
);

const Estado = ({ ok, texto }: { ok: boolean; texto: string }) => (
  <>
    <span className={`ponto ${ok ? "bg-ok" : ""}`} aria-hidden />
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
  return <Nota cor="bg-alerta">O programa da voz grátis está parado. Só faz falta para mandar áudio com voz de computador: o bot conversa por texto.</Nota>;
}

/** A chave salva não quer dizer que o número está conectado: aqui vale o que o WhatsApp responde agora. */
async function NotaWhatsapp() {
  const s = await situacaoWhatsapp();
  if (s.estado === "conectado") return <Nota cor="bg-ok">{s.numero ? `Conectado: ${numeroLegivel(s.numero)}.` : "Conectado."}</Nota>;
  if (s.estado === "fora_do_ar") return <Nota cor="bg-erro">{s.detalhe ?? "O programa do WhatsApp não respondeu."}</Nota>;
  return (
    <Nota cor={s.estado === "reconectando" ? "bg-alerta" : "bg-erro"}>
      {s.estado === "reconectando" ? "Reconectando. Costuma levar menos de um minuto." : "Desconectado. Leia o QR code com o celular, em Conversas."}
      {s.estado !== "reconectando" && (
        <Link href="/conversas" className="btn btn-linha btn-sm">
          Abrir Conversas
        </Link>
      )}
    </Nota>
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
