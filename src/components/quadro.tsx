"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { moverCartao } from "@/acoes/operacao";
import { gerarSitesEmLote, type RespostaSite } from "@/acoes/sites";
import { AprovarSite } from "@/components/aprovar-site";
import { EscolherIa } from "@/components/escolher-ia";
import { Icone } from "@/components/icones";
import { Avatar } from "@/components/ui";
import type { StatusSite } from "@/lib/briefing";
import { ETAPAS } from "@/lib/etapas";
import type { EscolhaIa } from "@/lib/sites/assinaturas";
import type { SituacaoSites } from "@/lib/sites/montador";

export type Cartao = { id: string; nome: string; cidade: string | null; etapa: string; ultimo: string | null; quando: string; valor: string | null; alerta: string | null; briefing: { revisado: boolean; site: StatusSite; erro: string | null } | null; /** Site da IA esperando aprovação. */ aprovar: { id: string; slug: string } | null };

const criando = (c: Cartao) => c.briefing?.site === "na_fila" || c.briefing?.site === "gerando";
/** Dá para pedir o site: tem briefing e não está sendo criado agora. */
const podeGerar = (c: Cartao) => !!c.briefing && !criando(c);

function SeloBriefing({ c }: { c: Cartao }) {
  if (!c.briefing) return null;
  const { site, revisado, erro } = c.briefing;
  const [classe, rotulo] = site === "na_fila" ? ["selo-info", "Site na fila"] : site === "gerando" ? ["selo-info", "Criando site…"] : c.aprovar ? ["selo-alerta", "Site para aprovar"] : site === "pronto" ? ["selo-ok", "Site pronto"] : site === "erro" ? ["selo-erro", "Site não saiu"] : revisado ? ["selo-ok", "Briefing pronto"] : ["", "Briefing a conferir"];
  return (
    <span className={`selo mt-1.5 ${classe}`} title={site === "erro" ? (erro ?? undefined) : undefined}>
      {rotulo}
    </span>
  );
}

/** Esteira: arrasta o cartão entre colunas (no celular, troca pela lista de etapas). */
export function Quadro({ cartoes, sites }: { cartoes: Cartao[]; sites: SituacaoSites }) {
  const [, iniciar] = useTransition();
  const [lista, mover] = useOptimistic(cartoes, (atual, { id, etapa }: { id: string; etapa: string }) => atual.map((c) => (c.id === id ? { ...c, etapa } : c)));
  const [sobre, setSobre] = useState<string | null>(null);
  // Seleção para gerar sites em lote
  const router = useRouter();
  const [selecionando, setSelecionando] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [ia, setIa] = useState<EscolhaIa>("");
  const [retorno, setRetorno] = useState<RespostaSite | null>(null);
  const [pedindo, pedir] = useTransition();
  const aptos = lista.filter(podeGerar);
  const paraAprovar = lista.filter((c) => c.aprovar).length;
  const escolhidos = aptos.filter((c) => marcados.has(c.id));
  const marcar = (id: string) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const sair = () => {
    setSelecionando(false);
    setMarcados(new Set());
  };
  const gerar = () =>
    pedir(async () => {
      const r = await gerarSitesEmLote(escolhidos.map((c) => c.id), ia).catch((): RespostaSite => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." }));
      setRetorno(r);
      if (r.ok) sair();
      router.refresh();
    });
  const COR: Record<string, string> = { ENCONTRADO: "var(--tinta-3)", PREVIA_PRONTA: "var(--info)", CONTATADO: "var(--alerta)", RESPONDEU: "var(--acao)", BRIEFING: "var(--acao)", PREVIA_ENVIADA: "var(--info)", NEGOCIANDO: "var(--alerta)", FECHADO: "var(--ok)", PRODUCAO: "var(--ok)", ENTREGUE: "var(--ok)", DESCARTADO: "var(--erro)" };

  const soltar = (id: string, etapa: string) => {
    if (lista.find((c) => c.id === id)?.etapa === etapa) return;
    iniciar(async () => {
      mover({ id, etapa });
      const r = await moverCartao(id, etapa).catch(() => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." }));
      setRetorno(!r || r.ok ? null : { ok: false, mensagem: r.mensagem });
    });
  };

  return (
    <>
    <div className="mb-4 flex min-h-[38px] flex-wrap items-center gap-2 text-[14px]">
      {selecionando ? (
        <>
          <button type="button" className="btn btn-acao btn-sm" onClick={gerar} disabled={!escolhidos.length || pedindo || !sites.pode}>
            {pedindo ? "Enviando…" : escolhidos.length ? `Gerar ${escolhidos.length} ${escolhidos.length === 1 ? "site" : "sites"}` : "Gerar sites"}
          </button>
          <button type="button" className="btn btn-linha btn-sm" onClick={() => setMarcados(new Set(escolhidos.length === aptos.length ? [] : aptos.map((c) => c.id)))} disabled={!aptos.length || pedindo}>
            {aptos.length > 0 && escolhidos.length === aptos.length ? "Desmarcar todos" : `Marcar todos com briefing (${aptos.length})`}
          </button>
          <EscolherIa ias={sites.ias} valor={ia} aoMudar={setIa} desligado={pedindo} />
          <button type="button" className="btn btn-fantasma btn-sm" onClick={sair} disabled={pedindo}>
            Cancelar
          </button>
          <span className="text-[13px] text-tinta-3">{sites.aviso ?? (sites.por === "api" ? "Só dá para marcar quem tem briefing. Cada site é uma chamada à IA, com custo em Custos." : "Só dá para marcar quem tem briefing. Os sites saem das suas assinaturas, sem custo extra.")}</span>
        </>
      ) : (
        <button
          type="button"
          className="btn btn-linha btn-sm"
          onClick={() => {
            setRetorno(null);
            setSelecionando(true);
          }}
        >
          <Icone nome="brilho" className="h-3.5 w-3.5" /> Gerar sites em lote
        </button>
      )}
      {!selecionando && !retorno?.mensagem && paraAprovar > 0 && (
        <span className="text-[13px] text-alerta">{paraAprovar === 1 ? "1 site espera sua aprovação." : `${paraAprovar} sites esperam sua aprovação.`}</span>
      )}
      {retorno?.mensagem && (
        <span role={retorno.ok ? "status" : "alert"} className={retorno.ok ? "text-ok" : "text-erro"}>
          {retorno.mensagem}
        </span>
      )}
    </div>
    <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
      <div className="escalonado grid min-w-[1080px] grid-cols-6 gap-3">
        {ETAPAS.map((e) => {
          const daqui = lista.filter((c) => c.etapa === e.id);
          return (
            <section
              key={e.id}
              aria-label={e.nome}
              onDragOver={(ev) => {
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={() => setSobre((s) => (s === e.id ? null : s))}
              onDrop={(ev) => {
                ev.preventDefault();
                setSobre(null);
                soltar(ev.dataTransfer.getData("text/plain"), e.id);
              }}
              className={`hachura hachura-cheia flex min-h-[64vh] flex-col rounded-[16px] border p-2.5 transition-colors ${sobre === e.id ? "border-acao bg-acao-suave" : "border-transparent bg-rebaixo/60"}`}
            >
              <header className="flex items-center justify-between px-1.5 pb-3 pt-1.5">
                <h2 className="flex items-center gap-2 text-[14px]">
                  <span className="h-2 w-2 rounded-full" style={{ background: COR[e.id] }} />
                  {e.nome}
                </h2>
                <span className="num rounded-full bg-superficie px-2 text-[12px] leading-5 text-tinta-2">{daqui.length}</span>
              </header>
              <ol className="flex flex-col gap-2">
                {daqui.map((c) => (
                  <li
                    key={c.id}
                    draggable={!selecionando}
                    onDragStart={(ev) => ev.dataTransfer.setData("text/plain", c.id)}
                    className="group cursor-grab rounded-[12px] border border-linha bg-superficie p-3 shadow-[var(--sombra)] transition-shadow hover:shadow-[var(--sombra-alta)] active:cursor-grabbing"
                  >
                    <div className="flex items-start gap-2.5">
                      {selecionando ? (
                        <label className="grid h-7 w-7 shrink-0 place-items-center" title={podeGerar(c) ? undefined : c.briefing ? "O site já está sendo criado" : "Sem briefing: abra o card e preencha"}>
                          <input type="checkbox" checked={marcados.has(c.id) && podeGerar(c)} disabled={!podeGerar(c) || pedindo} onChange={() => marcar(c.id)} aria-label={`Gerar site de ${c.nome}`} className="h-[18px] w-[18px] accent-[var(--acao)] disabled:opacity-30" />
                        </label>
                      ) : (
                        <Avatar nome={c.nome} tamanho={28} />
                      )}
                      <div className="min-w-0">
                        <Link href={`/negocios/${c.id}`} className="block text-[14px] font-semibold leading-snug hover:underline">
                          {c.nome}
                        </Link>
                        {c.cidade && <p className="text-[12px] text-tinta-3">{c.cidade}</p>}
                      </div>
                    </div>
                    {c.valor && <p className="num mt-1 text-[13px] text-ok">{c.valor}</p>}
                    <SeloBriefing c={c} />
                    {c.aprovar && !selecionando && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <a href={`/p/${c.aprovar.slug}`} target="_blank" rel="noreferrer" className="btn btn-linha btn-sm" aria-label={`Ver site de ${c.nome}`}>
                          Ver
                        </a>
                        <AprovarSite previaId={c.aprovar.id} nome={c.nome} aoAprovar={() => setRetorno(null)} />
                      </div>
                    )}
                    {c.alerta && <p className="mt-1 text-[12px] text-alerta">{c.alerta}</p>}
                    {c.ultimo && <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-tinta-2">{c.ultimo}</p>}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="whitespace-nowrap text-[11px] text-tinta-3">{c.quando}</span>
                      <select
                        aria-label="Mover para"
                        value={c.etapa}
                        onChange={(ev) => soltar(c.id, ev.target.value)}
                        className="max-w-[110px] rounded border border-linha bg-superficie px-1 py-0.5 text-[11px] text-tinta-2 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
                      >
                        {ETAPAS.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
    </>
  );
}
