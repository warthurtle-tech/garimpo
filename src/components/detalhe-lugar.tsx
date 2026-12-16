"use client";

import { ChevronDownIcon, ChevronLeftIcon, ChevronUpIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { BotaoLink, SeloEtapa } from "@/components/blocos";
import { BotaoIcone } from "@/components/botao-icone";
import { nomeBusca } from "@/components/buscas-feitas";
import { DoisTextos, Esperando } from "@/components/cliente";
import { juntar, nomeFonte } from "@/components/fontes-rastro";
import { ehCelular, textoNota } from "@/components/lugar";
import { MenuAcoes } from "@/components/menu-acoes";
import type { LugarPista } from "@/components/painel-oportunidades";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
        if (e.key === "Escape" && !document.querySelector("[role=menu], [role=dialog], [role=alertdialog]")) aoVoltar();
      }}
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-2">
        <Button variant="ghost" size="sm" onClick={aoVoltar}>
          <ChevronLeftIcon data-icon="inline-start" />
          {voltarPara}
        </Button>
        {posicao >= 0 && quantos > 1 && (
          <div className="flex items-center gap-1">
            <span className="mr-1 text-muted-foreground tabular-nums">
              {(posicao + 1).toLocaleString("pt-BR")} de {quantos.toLocaleString("pt-BR")}
            </span>
            <BotaoIcone nome="Lugar anterior" size="icon-sm" onClick={() => aoAndar(-1)}>
              <ChevronUpIcon />
            </BotaoIcone>
            <BotaoIcone nome="Próximo lugar" size="icon-sm" onClick={() => aoAndar(1)}>
              <ChevronDownIcon />
            </BotaoIcone>
          </div>
        )}
      </div>

      <div ref={corpo} className="rolagem flex min-h-0 flex-1 flex-col gap-5 px-4 pt-5 pb-8 lg:px-5">
        <div className="flex flex-col items-start gap-2">
          <div>
            <h2 ref={titulo} tabIndex={-1} className="text-xl leading-7 wrap-anywhere outline-none">
              {l.nome}
            </h2>
            <p className="wrap-anywhere text-muted-foreground">{[l.categoria, l.pista.cidade].filter(Boolean).join(" · ")}</p>
          </div>
          {etapa ? (
            <SeloEtapa etapa={etapa} nome={NOME_ETAPA[etapa as Etapa] ?? etapa} />
          ) : (
            boa && (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Badge variant="success">Boa chance</Badge>
                {porque}
              </p>
            )
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {ficha ? (
            <BotaoLink href={`/negocios/${ficha}`}>Abrir ficha</BotaoLink>
          ) : (
            <Button onClick={aoPor} disabled={ocupado} aria-busy={ocupado}>
              <DoisTextos um="Pôr na esteira" outro={<Esperando />} trocado={ocupado} />
            </Button>
          )}
          {zap && (
            <BotaoLink href={`https://wa.me/${zap}`} novaAba variant="outline">
              Abrir no WhatsApp
            </BotaoLink>
          )}
          <MenuAcoes
            nome="Mais ações"
            disabled={ocupado}
            itens={[
              ...marcas.map(([m, rotulo]) => ({ rotulo, aoEscolher: () => aoMarcar(m) })),
              !!l.linkMaps && { rotulo: "Abrir no Google Maps", href: l.linkMaps, novaAba: true },
              etapa === "DESCARTADO" ? { rotulo: "Voltar para a esteira", aoEscolher: () => aoMarcar("ENCONTRADO") } : !(etapa && ganhou(etapa)) && { rotulo: "Descartar", aoEscolher: () => aoMarcar("DESCARTADO") },
            ]}
          />
        </div>

        <dl className="divide-y border-y">
          <Dado nome="Telefone">
            {l.telefone ? (
              <>
                <a href={`tel:${l.telefone.replace(/[^\d+]/g, "")}`} className="link tabular-nums">
                  {numeroLegivel(l.telefone)}
                </a>{" "}
                <span className="text-muted-foreground">{celular ? "celular" : "fixo"}</span>
              </>
            ) : (
              "Não achamos"
            )}
          </Dado>
          <Dado nome="Site">
            {site.url ? (
              <a href={site.url} target="_blank" rel="noopener noreferrer" className="link wrap-anywhere">
                {site.exibicao}
              </a>
            ) : (
              "Não tem"
            )}
          </Dado>
          <Dado nome="Nota">
            {nota ? (
              <span className="tabular-nums">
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
          <Button variant="outline" onClick={aoBuscarAoRedor}>
            Buscar ao redor deste lugar
          </Button>
        ) : (
          <p className="text-muted-foreground">Este lugar veio sem posição no mapa.</p>
        )}

        {buscas.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm">Buscas em que apareceu</h3>
            <ul className="flex flex-col gap-1">
              {buscas.slice(0, 5).map((b) => (
                <li key={b.id} className="flex items-baseline justify-between gap-3">
                  <button type="button" onClick={() => aoVerBusca(b.id)} className="link min-w-0 text-left wrap-anywhere">
                    {nomeBusca(b)}
                  </button>
                  <span className="shrink-0 text-muted-foreground tabular-nums">{dia(b.criadaEm)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {l.pista.fontes.length > 0 && (
          <p className="text-muted-foreground">
            Achado em {juntar(l.pista.fontes.map(nomeFonte))}. Visto pela primeira vez em {dia(l.pista.primeiraVez)}.
          </p>
        )}
      </div>
    </div>
  );
}

function Dado({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[--spacing(21)_minmax(0,1fr)] gap-3 py-2.5">
      <dt className="text-muted-foreground">{nome}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}
