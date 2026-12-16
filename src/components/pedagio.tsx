"use client";

import { ArrowUpRightIcon, CheckIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { BotaoLink, Lista } from "@/components/blocos";
import { LogoMarca } from "@/components/marcas";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";

export type ItemPedagio = { id: string; titulo: string; texto: string; acao: string; link: string; marca: string };

const CHAVE = "garimpo:pedagio";

/** Os favores do pedágio. O que já foi feito fica guardado neste navegador. */
export function ListaPedagio({ itens }: { itens: ItemPedagio[] }) {
  const [feitos, setFeitos] = useState<string[]>([]);
  useEffect(() => {
    try {
      setFeitos(JSON.parse(localStorage.getItem(CHAVE) ?? "[]"));
    } catch {
      /* sem armazenamento */
    }
  }, []);
  const marcar = (id: string, sim: boolean) => {
    const novo = sim ? [...new Set([...feitos, id])] : feitos.filter((x) => x !== id);
    setFeitos(novo);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(novo));
    } catch {
      /* sem armazenamento */
    }
  };
  const total = itens.filter((i) => feitos.includes(i.id)).length;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground" role="status">
        {total === itens.length ? "Pedágio pago. Bom garimpo!" : `${total} de ${itens.length} feitos`}
      </p>
      <Lista>
        {itens.map((i) => (
          <Item key={i.id} variant="row" role="listitem">
            <ItemMedia>
              <LogoMarca id={i.marca} tamanho={28} />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{i.titulo}</ItemTitle>
              <ItemDescription>{i.texto}</ItemDescription>
            </ItemContent>
            <ItemActions>
              {feitos.includes(i.id) ? (
                <Button variant="ghost" size="sm" aria-pressed onClick={() => marcar(i.id, false)} aria-label={`Feito: ${i.titulo}. Clique para desmarcar`}>
                  <CheckIcon data-icon="inline-start" />
                  Feito
                </Button>
              ) : (
                <BotaoLink href={i.link} novaAba variant="outline" size="sm" onClick={() => marcar(i.id, true)}>
                  {i.acao}
                  <ArrowUpRightIcon data-icon="inline-end" aria-hidden />
                </BotaoLink>
              )}
            </ItemActions>
          </Item>
        ))}
      </Lista>
    </div>
  );
}
