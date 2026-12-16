"use client";

import { Trash2Icon } from "lucide-react";
import { useContext } from "react";

import { dataHora, Lista, Vazio } from "@/components/blocos";
import { Confirmar, Fechavel } from "@/components/cliente";
import { juntar, nomeFonte } from "@/components/fontes-rastro";
import { Item, ItemActions, ItemContent, ItemDescription } from "@/components/ui/item";
import type { BuscaResumo } from "@/lib/oportunidades";

/** "barbearia em Passo Fundo" ou, na busca ao redor, "barbearia a até 10 km de Navalha de Ouro". */
export const nomeBusca = (b: Pick<BuscaResumo, "termo" | "cidade" | "modo">) => `${b.termo} ${b.modo === "raio" ? "a até" : "em"} ${b.cidade}`;

/** Histórico do Rastro: escolher uma busca filtra a lista e o mapa. */
export function BuscasFeitas({ buscas, atual, aoVer, aoApagar }: { buscas: BuscaResumo[]; atual: string | null; aoVer: (id: string | null) => void; aoApagar: (id: string) => void }) {
  const fechar = useContext(Fechavel);
  if (!buscas.length) return <Vazio dentro titulo="Nenhuma busca guardada" texto="As próximas buscas do Rastro aparecem aqui." />;
  return (
    <Lista>
      {buscas.map((b) => {
        const falhas = Object.keys(b.erros);
        return (
          <Item key={b.id} variant="row" role="listitem" className="relative hover:bg-muted">
            <ItemContent>
              <button
                type="button"
                aria-current={atual === b.id || undefined}
                onClick={() => {
                  aoVer(b.id);
                  fechar?.();
                }}
                className="text-left font-medium wrap-anywhere outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
              >
                {nomeBusca(b)}
                {atual === b.id && <span className="font-normal text-muted-foreground"> (na tela)</span>}
              </button>
              <ItemDescription className="tabular-nums">
                {dataHora(b.criadaEm)}. {b.encontrados} {b.encontrados === 1 ? "lugar" : "lugares"}
                {b.novos > 0 && `, ${b.novos} ${b.novos === 1 ? "novo" : "novos"}`}
              </ItemDescription>
              {(falhas.length > 0 || b.parcial) && (
                <ItemDescription className="text-warning" title={falhas.map((f) => `${nomeFonte(f)}: ${b.erros[f]}`).join("\n") || undefined}>
                  {falhas.length > 0 ? `${juntar(falhas.map(nomeFonte))} não ${falhas.length === 1 ? "respondeu" : "responderam"}` : "Parou antes do fim"}
                </ItemDescription>
              )}
            </ItemContent>
            {/* Por cima do nome, que cobre a linha inteira. */}
            <ItemActions className="relative -mr-2">
              <Confirmar
                acao={() => aoApagar(b.id)}
                titulo={`Apagar a busca ${nomeBusca(b)}?`}
                aviso="Os lugares que só ela achou saem de Oportunidades. Quem já está na esteira continua."
                sim="Apagar busca"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                aria-label={`Apagar a busca ${nomeBusca(b)}`}
              >
                <Trash2Icon />
              </Confirmar>
            </ItemActions>
          </Item>
        );
      })}
    </Lista>
  );
}
