"use client";

import { ChevronDown, ChevronLeft, ChevronUp, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

import { nomeBusca } from "@/components/buscas-feitas";
import { juntar, nomeFonte } from "@/components/fontes-rastro";
import { ehCelular, textoNota } from "@/components/lugar";
import { MenuAcoes } from "@/components/menu-acoes";
import type { LugarPista } from "@/components/painel-oportunidades";
import { SeloEtapa } from "@/components/ui";
import { ganhou, NOME_ETAPA, ordemEtapa, type Etapa } from "@/lib/etapas";
import type { BuscaResumo } from "@/lib/oportunidades";
import { classificarSite } from "@/lib/site";
import { normalizarNumero, numeroLegivel } from "@/lib/telefone";

/** Para onde dá para mover daqui; o resto da esteira se mexe na ficha. */
export type Marca = "ENCONTRADO" | "CONTATADO" | "RESPONDEU" | "FECHADO" | "DESCARTADO";
const MARCAS: [Marca, string][] = [
  ["CONTATADO", "Marcar como contatado"],
  ["RESPONDEU", "Marcar que respondeu"],
  ["FECHADO", "Marcar como pago"],
];

const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "America/Sao_Paulo" });

export function DetalheLugar({
  lugar: l,
  etapa,
  ficha,
  boa,
  ocupado,
  posicao,
  quantos,
  voltarPara,
  aoVoltar,
  aoAndar,
  aoPor,
  aoMarcar,
  aoBuscarAoRedor,
  buscas,
  aoVerBusca,
}: {
  lugar: LugarPista;
  etapa: string | null;
  ficha?: string;
  boa: boolean;
  ocupado: boolean;
  /** Lugar na lista filtrada (-1 quando os filtros o esconderam). */
  posicao: number;
  quantos: number;
  voltarPara: string;
  aoVoltar: () => void;
  aoAndar: (passo: 1 | -1) => void;
  aoPor: () => void;
  aoMarcar: (etapa: Marca) => void;
  aoBuscarAoRedor: () => void;
  buscas: BuscaResumo[];
  aoVerBusca: (id: string) => void;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus({ preventScroll: true });
  }, []);
  const corpo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Com chaves: no Chrome novo, scrollTo devolve uma promessa e o React a tomaria por limpeza.
    corpo.current?.scrollTo(0, 0);
  }, [l.id]);

  const site = classificarSite(l.site);
  const celular = ehCelular(l.telefone);
  const zap = celular ? normalizarNumero(l.telefone) : null;
  const nota = l.nota == null ? "" : textoNota(l.nota);
  const porque = juntar(
    [site.tipo === "nenhum" ? "não tem site" : site.tipo === "social" ? `${site.rotulo.replace(/^só/, "só tem")}` : "", (l.nota ?? 0) >= 4 ? `nota ${nota}` : "", celular ? "tem celular" : ""].filter(Boolean),
  );
  const marcas = etapa === "DESCARTADO" ? [] : MARCAS.filter(([m]) => ordemEtapa(m) > (etapa ? ordemEtapa(etapa) : -1));

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !document.querySelector(":popover-open, dialog[open]")) aoVoltar();
      }}
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-linha px-2">
        <button type="button" onClick={aoVoltar} className="btn btn-fantasma btn-sm">
          <ChevronLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden /> {voltarPara}
        </button>
        {posicao >= 0 && quantos > 1 && (
          <div className="flex items-center gap-1">
            <span className="num mr-1 text-[13px] text-tinta-3">
              {(posicao + 1).toLocaleString("pt-BR")} de {quantos.toLocaleString("pt-BR")}
            </span>
            <button type="button" onClick={() => aoAndar(-1)} className="btn btn-fantasma btn-sm btn-icone" aria-label="Lugar anterior" title="Lugar anterior">
              <ChevronUp className="h-4 w-4" strokeWidth={1.8} />
            </button>
            <button type="button" onClick={() => aoAndar(1)} className="btn btn-fantasma btn-sm btn-icone" aria-label="Próximo lugar" title="Próximo lugar">
              <ChevronDown className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </div>
        )}
      </div>

      <div ref={corpo} className="rolagem min-h-0 flex-1 px-4 pb-8 pt-5 lg:px-5">
        <h2 ref={titulo} tabIndex={-1} className="text-[20px] leading-7 outline-none [overflow-wrap:anywhere]">
          {l.nome}
        </h2>
        <p className="text-[14px] text-tinta-3 [overflow-wrap:anywhere]">{[l.categoria, l.pista.cidade].filter(Boolean).join(" · ")}</p>
        {etapa ? (
          <p className="mt-2">
            <SeloEtapa etapa={etapa} nome={NOME_ETAPA[etapa as Etapa] ?? etapa} />
          </p>
        ) : (
          boa && (
            <p className="mt-2 text-[14px]">
              <span className="selo selo-ok mr-1.5">Boa chance</span>
              <span className="text-tinta-2">{porque}</span>
            </p>
          )
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {ficha ? (
            <Link href={`/negocios/${ficha}`} className="btn btn-acao">
              Abrir ficha
            </Link>
          ) : (
            <button type="button" onClick={aoPor} disabled={ocupado} aria-busy={ocupado} className="btn btn-acao">
              Pôr na esteira
            </button>
          )}
          {zap && (
            <a href={`https://wa.me/${zap}`} target="_blank" rel="noopener noreferrer" className="btn btn-linha">
              Abrir no WhatsApp
            </a>
          )}
          <MenuAcoes rotulo={<MoreHorizontal className="h-[18px] w-[18px]" aria-hidden />} nome="Mais ações" desligado={ocupado}>
            {marcas.map(([m, nome]) => (
              <button key={m} type="button" onClick={() => aoMarcar(m)}>
                {nome}
              </button>
            ))}
            {l.linkMaps && (
              <a href={l.linkMaps} target="_blank" rel="noopener noreferrer">
                Abrir no Google Maps
              </a>
            )}
            {etapa === "DESCARTADO" ? (
              <button type="button" onClick={() => aoMarcar("ENCONTRADO")}>
                Voltar para a esteira
              </button>
            ) : (
              !(etapa && ganhou(etapa)) && (
                <button type="button" onClick={() => aoMarcar("DESCARTADO")} className="text-erro">
                  Descartar
                </button>
              )
            )}
          </MenuAcoes>
        </div>

        <dl className="mt-6 divide-y divide-linha border-y border-linha text-[14px]">
          <Dado nome="Telefone">
            {l.telefone ? (
              <>
                <a href={`tel:${l.telefone.replace(/[^\d+]/g, "")}`} className="link num">
                  {numeroLegivel(l.telefone)}
                </a>{" "}
                <span className="text-tinta-3">{celular ? "celular" : "fixo"}</span>
              </>
            ) : (
              "Não achamos"
            )}
          </Dado>
          <Dado nome="Site">
            {site.url ? (
              <a href={site.url} target="_blank" rel="noopener noreferrer" className="link [overflow-wrap:anywhere]">
                {site.exibicao}
              </a>
            ) : (
              "Não tem"
            )}
          </Dado>
          <Dado nome="Nota">
            {nota ? (
              <span className="num">
                {nota}
                {!!l.totalAvaliacoes && ` em ${l.totalAvaliacoes.toLocaleString("pt-BR")} ${l.totalAvaliacoes === 1 ? "avaliação" : "avaliações"}`}
              </span>
            ) : (
              "Sem avaliações"
            )}
          </Dado>
          {l.endereco && <Dado nome="Endereço">{l.endereco}</Dado>}
        </dl>

        {l.latitude != null ? (
          <button type="button" onClick={aoBuscarAoRedor} className="btn btn-linha mt-5 w-full">
            Buscar ao redor deste lugar
          </button>
        ) : (
          <p className="mt-5 text-[13px] text-tinta-3">Este lugar veio sem posição no mapa.</p>
        )}

        {buscas.length > 0 && (
          <>
            <h3 className="mt-7 text-[14px]">Buscas em que apareceu</h3>
            <ul className="mt-1.5 space-y-1 text-[13px]">
              {buscas.slice(0, 5).map((b) => (
                <li key={b.id} className="flex items-baseline justify-between gap-3">
                  <button type="button" onClick={() => aoVerBusca(b.id)} className="link min-w-0 text-left [overflow-wrap:anywhere]">
                    {nomeBusca(b)}
                  </button>
                  <span className="num shrink-0 text-tinta-3">{dia(b.criadaEm)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {l.pista.fontes.length > 0 && (
          <p className="mt-5 text-[13px] text-tinta-3">
            Achado em {juntar(l.pista.fontes.map(nomeFonte))}. Visto pela primeira vez em {dia(l.pista.primeiraVez)}.
          </p>
        )}
      </div>
    </div>
  );
}

function Dado({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 py-2.5">
      <dt className="text-tinta-3">{nome}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
