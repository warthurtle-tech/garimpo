"use client";

import { Trash2 } from "lucide-react";
import { useContext } from "react";

import { Confirmar, Fechavel } from "@/components/cliente";
import { juntar, nomeFonte } from "@/components/fontes-rastro";
import { dataHora, Vazio } from "@/components/ui";
import type { BuscaResumo } from "@/lib/oportunidades";

/** "barbearia em Passo Fundo" ou, na busca ao redor, "barbearia a até 10 km de Navalha de Ouro". */
export const nomeBusca = (b: Pick<BuscaResumo, "termo" | "cidade" | "modo">) => `${b.termo} ${b.modo === "raio" ? "a até" : "em"} ${b.cidade}`;

/** Histórico do Rastro: escolher uma busca filtra a lista e o mapa. */
export function BuscasFeitas({ buscas, atual, aoVer, aoApagar }: { buscas: BuscaResumo[]; atual: string | null; aoVer: (id: string | null) => void; aoApagar: (id: string) => void }) {
  const fechar = useContext(Fechavel);
  if (!buscas.length) return <Vazio dentro titulo="Nenhuma busca guardada" texto="As próximas buscas do Rastro aparecem aqui." />;
  return (
    <ul className="caixa lista">
      {buscas.map((b) => {
        const falhas = Object.keys(b.erros);
        return (
          <li key={b.id} className="linha-clicavel relative flex items-center gap-3 py-3 pl-4 pr-2">
            <div className="min-w-0 flex-1">
              <button
                type="button"
                aria-current={atual === b.id || undefined}
                onClick={() => {
                  aoVer(b.id);
                  fechar?.();
                }}
                className="block w-full text-left text-[14px] font-medium [overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-foco"
              >
                {nomeBusca(b)}
                {atual === b.id && <span className="font-normal text-tinta-3"> (na tela)</span>}
              </button>
              <p className="num text-[13px] text-tinta-3">
                {dataHora(b.criadaEm)}. {b.encontrados} {b.encontrados === 1 ? "lugar" : "lugares"}
                {b.novos > 0 && `, ${b.novos} ${b.novos === 1 ? "novo" : "novos"}`}
              </p>
              {(falhas.length > 0 || b.parcial) && (
                <p className="text-[13px] text-alerta [overflow-wrap:anywhere]" title={falhas.map((f) => `${nomeFonte(f)}: ${b.erros[f]}`).join("\n") || undefined}>
                  {falhas.length > 0 ? `${juntar(falhas.map(nomeFonte))} não ${falhas.length === 1 ? "respondeu" : "responderam"}` : "Parou antes do fim"}
                </p>
              )}
            </div>
            <form action={() => aoApagar(b.id)} className="relative z-10">
              <Confirmar
                titulo={`Apagar a busca ${nomeBusca(b)}?`}
                aviso="Os lugares que só ela achou saem de Oportunidades. Quem já está na esteira continua."
                sim="Apagar busca"
                className="btn btn-fantasma btn-sm btn-icone text-tinta-3"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.8} aria-hidden />
                <span className="sr-only">Apagar a busca {nomeBusca(b)}</span>
              </Confirmar>
            </form>
          </li>
        );
      })}
    </ul>
  );
}
