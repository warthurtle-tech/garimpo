"use client";

import { ArrowUpRight, Check } from "lucide-react";
import { useEffect, useState } from "react";

import { LogoMarca } from "@/components/marcas";
import { Linha } from "@/components/ui";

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
    <>
      <p className="mb-2.5 text-[13px] text-tinta-3" role="status">
        {total === itens.length ? "Pedágio pago. Bom garimpo!" : `${total} de ${itens.length} feitos`}
      </p>
      <ul className="caixa lista">
        {itens.map((i) => {
          const feito = feitos.includes(i.id);
          return (
            <li key={i.id} className="flex items-center pl-4 sm:pl-5">
              <LogoMarca id={i.marca} tamanho={28} />
              <div className="min-w-0 flex-1">
                <Linha titulo={i.titulo} texto={i.texto}>
                  {feito ? (
                    <button type="button" className="btn btn-fantasma btn-sm" aria-pressed onClick={() => marcar(i.id, false)} aria-label={`Feito: ${i.titulo}. Clique para desmarcar`}>
                      <Check className="h-4 w-4 text-ok" strokeWidth={2} aria-hidden /> Feito
                    </button>
                  ) : (
                    <a href={i.link} target="_blank" rel="noreferrer" className="btn btn-linha btn-sm" onClick={() => marcar(i.id, true)}>
                      {i.acao} <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
                    </a>
                  )}
                </Linha>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
