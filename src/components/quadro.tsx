"use client";

import { ArrowRightLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";

import { moverCartao } from "@/acoes/operacao";
import { gerarSitesEmLote, type RespostaSite } from "@/acoes/sites";
import { AprovarSite } from "@/components/aprovar-site";
import { EscolherIa } from "@/components/escolher-ia";
import { Aviso } from "@/components/ui";
import type { StatusSite } from "@/lib/briefing";
import { ETAPAS } from "@/lib/etapas";
import type { EscolhaIa } from "@/lib/sites/assinaturas";
import type { SituacaoSites } from "@/lib/sites/montador";

export type Cartao = { id: string; nome: string; cidade: string | null; etapa: string; ultimo: string | null; quando: string; valor: string | null; alerta: string | null; briefing: { revisado: boolean; site: StatusSite; erro: string | null } | null; /** Site da IA esperando aprovação. */ aprovar: { id: string; slug: string } | null };

const criando = (c: Cartao) => c.briefing?.site === "na_fila" || c.briefing?.site === "gerando";
/** Dá para pedir o site: tem briefing e não está sendo criado agora. */
const podeGerar = (c: Cartao) => !!c.briefing && !criando(c);

/** Só o que pede atenção vira selo; cartão sem novidade fica limpo. */
function seloDe(c: Cartao): { classe: string; texto: string; dica?: string } | null {
  const b = c.briefing;
  if (b?.site === "na_fila") return { classe: "selo-info", texto: "Site na fila" };
  if (b?.site === "gerando") return { classe: "selo-info", texto: "Criando o site" };
  if (c.aprovar) return { classe: "selo-alerta", texto: "Site para aprovar" };
  if (b?.site === "erro") return { classe: "selo-erro", texto: "Site não saiu", dica: b.erro ?? undefined };
  if (c.alerta) return { classe: "", texto: c.alerta };
  if (b && c.etapa === "BRIEFING") return { classe: "", texto: b.revisado ? "Briefing pronto" : "Briefing a conferir" };
  return null;
}

/** Esteira: uma coluna por etapa. No computador arrasta; no celular mostra uma etapa por vez e move pela lista. */
export function Quadro({ cartoes, sites }: { cartoes: Cartao[]; sites: SituacaoSites }) {
  const [, iniciar] = useTransition();
  const [lista, mover] = useOptimistic(cartoes, (atual, { id, etapa }: { id: string; etapa: string }) => atual.map((c) => (c.id === id ? { ...c, etapa } : c)));
  const [sobre, setSobre] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string>(() => ETAPAS.find((e) => cartoes.some((c) => c.etapa === e.id))?.id ?? ETAPAS[0].id);
  const quadro = useRef<HTMLDivElement>(null);
  // Seleção para gerar sites em lote
  const router = useRouter();
  const [selecionando, setSelecionando] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [ia, setIa] = useState<EscolhaIa>("");
  const [retorno, setRetorno] = useState<RespostaSite | null>(null);
  const [pedindo, pedir] = useTransition();

  const irPara = (etapa: string, suave = true) => {
    setAberta(etapa);
    const alvo = document.getElementById(etapa);
    if (!alvo || !quadro.current?.contains(alvo)) return;
    quadro.current.scrollTo({ left: alvo.offsetLeft - quadro.current.offsetLeft - parseFloat(getComputedStyle(quadro.current).paddingLeft), behavior: suave && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  };
  // Vindo da Visão geral com a etapa no endereço (/esteira#NEGOCIANDO).
  useEffect(() => {
    const pedida = window.location.hash.slice(1);
    if (ETAPAS.some((e) => e.id === pedida)) irPara(pedida, false);
  }, []);

  const aptos = lista.filter(podeGerar);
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

  const soltar = (id: string, etapa: string) => {
    if (!lista.some((c) => c.id === id) || lista.find((c) => c.id === id)?.etapa === etapa) return;
    iniciar(async () => {
      mover({ id, etapa });
      const r = await moverCartao(id, etapa).catch(() => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." }));
      setRetorno(!r || r.ok ? null : { ok: false, mensagem: r.mensagem });
    });
  };

  return (
    <>
      {selecionando ? (
        <div className="mb-3 flex min-h-9 flex-wrap items-center gap-2 lg:px-10">
          <button type="button" className="btn btn-acao btn-sm" onClick={gerar} disabled={!escolhidos.length || pedindo || !sites.pode}>
            {pedindo ? "Enviando…" : escolhidos.length ? `Gerar ${escolhidos.length} ${escolhidos.length === 1 ? "site" : "sites"}` : "Gerar sites"}
          </button>
          <button type="button" className="btn btn-linha btn-sm" onClick={() => setMarcados(new Set(escolhidos.length === aptos.length ? [] : aptos.map((c) => c.id)))} disabled={pedindo}>
            {escolhidos.length === aptos.length ? "Desmarcar todos" : `Marcar os ${aptos.length} com briefing`}
          </button>
          <EscolherIa ias={sites.ias} valor={ia} aoMudar={setIa} desligado={pedindo} />
          <button type="button" className="btn btn-fantasma btn-sm" onClick={sair} disabled={pedindo}>
            Cancelar
          </button>
          <span className="text-[13px] text-tinta-3">{sites.aviso ?? (sites.por === "api" ? "Cada site é uma chamada à IA, com custo em Custos." : "Saem das suas assinaturas, sem custo extra.")}</span>
        </div>
      ) : (
        <div className="mb-3 flex items-center gap-3 lg:px-10">
          <nav aria-label="Etapas" data-faixa className="-mx-4 flex min-w-0 flex-1 gap-0.5 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:-ml-2.5 lg:pl-0 lg:pr-8 lg:[mask-image:linear-gradient(to_right,#000_calc(100%-32px),transparent)]">
            {ETAPAS.map((e) => {
              const n = lista.filter((c) => c.etapa === e.id).length;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => irPara(e.id)}
                  aria-current={aberta === e.id ? "true" : undefined}
                  className={`flex h-8 shrink-0 scroll-mx-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] text-tinta-2 hover:text-tinta pointer-coarse:h-10 pointer-coarse:px-3 max-lg:aria-[current]:bg-realce max-lg:aria-[current]:font-medium max-lg:aria-[current]:text-tinta`}
                >
                  {e.nome} <span className="num text-tinta-3">{n}</span>
                </button>
              );
            })}
          </nav>
          {aptos.length > 0 && (
            <button
              type="button"
              className="btn btn-linha btn-sm max-lg:hidden"
              onClick={() => {
                setRetorno(null);
                setSelecionando(true);
              }}
            >
              Gerar vários sites
            </button>
          )}
        </div>
      )}

      {retorno?.mensagem && (
        <Aviso tipo={retorno.ok ? "ok" : "erro"} className="mb-3 lg:mx-10">
          {retorno.mensagem}
        </Aviso>
      )}

      <div ref={quadro} className="flex gap-3 lg:min-h-0 lg:flex-1 lg:overflow-x-auto lg:px-10 lg:pb-5 [overscroll-behavior-x:contain]">
        {ETAPAS.map((e) => {
          const daqui = lista.filter((c) => c.etapa === e.id);
          return (
            <section
              key={e.id}
              id={e.id}
              aria-label={e.nome}
              onDragOver={(ev) => {
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={(ev) => {
                if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setSobre((s) => (s === e.id ? null : s));
              }}
              onDrop={(ev) => {
                ev.preventDefault();
                setSobre(null);
                soltar(ev.dataTransfer.getData("text/plain"), e.id);
              }}
              className={`flex min-w-0 flex-col max-lg:w-full lg:w-[264px] lg:shrink-0 lg:rounded-xl lg:bg-rebaixo ${aberta === e.id ? "" : "max-lg:hidden"} ${sobre === e.id ? "outline-2 -outline-offset-2 outline-foco" : ""}`}
            >
              <header className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-3 max-lg:hidden" title={e.dica}>
                <h2 className="truncate text-[14px] font-medium tracking-normal">{e.nome}</h2>
                <span className="num text-[13px] text-tinta-3">{daqui.length}</span>
              </header>
              <p className="pb-3 text-[13px] text-tinta-3 lg:hidden">{e.dica}</p>
              <ol className="rolagem flex min-h-16 flex-col gap-2 lg:flex-1 lg:px-2 lg:pb-2 max-lg:overflow-visible">
                {daqui.map((c) => (
                  <CartaoNegocio
                    key={c.id}
                    c={c}
                    arrastado={arrastando === c.id}
                    aoArrastar={(sim) => setArrastando(sim ? c.id : null)}
                    aoMover={(etapa) => soltar(c.id, etapa)}
                    aoAprovar={() => setRetorno(null)}
                    selecao={selecionando ? { pode: podeGerar(c) && !pedindo, marcado: marcados.has(c.id) && podeGerar(c), marcar: () => marcar(c.id) } : null}
                  />
                ))}
                {!daqui.length && <li className="py-8 text-center text-[13px] text-tinta-3 lg:hidden">Ninguém nesta etapa.</li>}
              </ol>
            </section>
          );
        })}
      </div>
    </>
  );
}

type Selecao = { pode: boolean; marcado: boolean; marcar: () => void } | null;

function CartaoNegocio({ c, arrastado, aoArrastar, aoMover, aoAprovar, selecao }: { c: Cartao; arrastado: boolean; aoArrastar: (sim: boolean) => void; aoMover: (etapa: string) => void; aoAprovar: () => void; selecao: Selecao }) {
  const selo = seloDe(c);
  return (
    <li
      draggable={!selecao}
      onDragStart={(ev) => {
        ev.dataTransfer.setData("text/plain", c.id);
        ev.dataTransfer.effectAllowed = "move";
        aoArrastar(true);
      }}
      onDragEnd={() => aoArrastar(false)}
      className={`relative shrink-0 rounded-lg border border-linha bg-superficie p-3 [@media(hover:hover)_and_(pointer:fine)]:hover:border-linha-forte ${arrastado || (selecao && !selecao.pode) ? "opacity-50" : ""}`}
    >
      <div className="flex items-start gap-2">
        {selecao && (
          <input type="checkbox" checked={selecao.marcado} disabled={!selecao.pode} onChange={selecao.marcar} aria-label={`Gerar site de ${c.nome}`} title={selecao.pode ? undefined : c.briefing ? "O site já está sendo criado" : "Sem briefing"} className="caixinha relative z-10 mt-0.5" />
        )}
        <div className="min-w-0 flex-1">
          {selecao ? (
            <p className="text-[14px] font-medium leading-snug [overflow-wrap:anywhere]">{c.nome}</p>
          ) : (
            // O cartão inteiro abre a ficha; os botões de dentro ficam por cima.
            <Link href={`/negocios/${c.id}`} draggable={false} className="text-[14px] font-medium leading-snug [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-lg after:content-['']">
              {c.nome}
            </Link>
          )}
          <p className="mt-0.5 truncate text-[13px] text-tinta-3">
            <span className="num">{c.quando}</span>
            {c.cidade ? ` · ${c.cidade}` : ""}
          </p>
        </div>
        {!selecao && (
          <label className="relative z-10 -mr-1.5 -mt-1.5 grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-md text-tinta-3 hover:bg-rebaixo hover:text-tinta has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco pointer-coarse:h-10 pointer-coarse:w-10" title="Mover para outra etapa">
            <ArrowRightLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden />
            <select aria-label={`Mover ${c.nome} para outra etapa`} value={c.etapa} onChange={(ev) => aoMover(ev.target.value)} className="absolute inset-0 cursor-pointer text-[16px] opacity-0">
              {ETAPAS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {c.ultimo && <p className="mt-1.5 truncate text-[13px] text-tinta-2">{c.ultimo}</p>}
      {(selo || c.valor) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {c.valor && <span className="num text-[13px] font-medium text-ok">{c.valor}</span>}
          {selo && (
            <span className={`selo ${selo.classe}`} title={selo.dica}>
              {selo.texto}
            </span>
          )}
        </div>
      )}
      {c.aprovar && !selecao && (
        <div className="relative z-10 mt-2.5 flex flex-wrap gap-1.5">
          <AprovarSite previaId={c.aprovar.id} nome={c.nome} aoAprovar={aoAprovar} />
          <a href={`/p/${c.aprovar.slug}`} target="_blank" rel="noreferrer" className="btn btn-linha btn-sm" aria-label={`Ver o site de ${c.nome}`}>
            Ver o site
          </a>
        </div>
      )}
    </li>
  );
}
