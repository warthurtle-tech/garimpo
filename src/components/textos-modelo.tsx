"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { salvarTrocas } from "@/acoes/material";
import { Linhas } from "@/components/blocos";
import { Enviar, useFormulario } from "@/components/cliente";
import { Escolha } from "@/components/escolhas";
import { Button } from "@/components/ui/button";
import { CardFooter } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field";
import { Item, ItemContent, ItemDescription } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";

type Texto = { texto: string; onde: string; sugestao: string | null };

/** Cada texto achado na página e o dado do cliente que entra no lugar dele. */
export function TextosModelo({ id, lista, campos, escolhidos }: { id: string; lista: Texto[]; campos: { id: string; rotulo: string }[]; escolhidos: Record<string, string> }) {
  const router = useRouter();
  const { ref, estado, despachar } = useFormulario(salvarTrocas.bind(null, id));
  const [para, setPara] = useState(escolhidos);
  useEffect(() => {
    if (!estado?.ok) return;
    if (estado.mensagem) toast.add({ title: estado.mensagem, type: "success" });
    router.refresh();
  }, [estado, router]);
  const sugeridos = lista.filter((c) => c.sugestao && !para[c.texto]);
  const nome = (campo: string) => campos.find((c) => c.id === campo)?.rotulo ?? campo;
  const opcoes = [{ valor: "", rotulo: "Deixar como está" }, ...campos.map((v) => ({ valor: v.id, rotulo: v.rotulo }))];
  return (
    <form ref={ref} action={despachar}>
      {sugeridos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-muted px-4 py-2.5 sm:px-5">
          <p>{sugeridos.length === 1 ? "1 texto parece ser dado do cliente." : `${sugeridos.length} textos parecem ser dados do cliente.`}</p>
          <Button variant="outline" size="sm" onClick={() => setPara((p) => ({ ...p, ...Object.fromEntries(sugeridos.map((c) => [c.texto, c.sugestao!])) }))}>
            Usar as sugestões
          </Button>
        </div>
      )}
      <Linhas>
        {lista.map((c, i) => (
          <Item key={c.texto} variant="row" role="listitem" className="flex-wrap gap-y-2 py-3 sm:flex-nowrap">
            <input type="hidden" name={`de_${i}`} value={c.texto} />
            <ItemContent className="max-sm:basis-full">
              <p className="line-clamp-2 wrap-anywhere" title={c.texto}>
                {c.texto}
              </p>
              <ItemDescription className="first-letter:uppercase">
                {c.onde}
                {c.sugestao && !para[c.texto] && `, parece ser: ${nome(c.sugestao)}`}
              </ItemDescription>
            </ItemContent>
            <Escolha name={`para_${i}`} valor={para[c.texto] ?? ""} aoMudar={(v) => setPara((p) => ({ ...p, [c.texto]: v }))} opcoes={opcoes} className="w-full sm:w-48" aria-label={`O que entra no lugar de: ${c.texto}`} />
          </Item>
        ))}
      </Linhas>
      <CardFooter className="flex-wrap gap-x-4 gap-y-2 rounded-none border-t py-3 [.border-t]:pt-3">
        <Enviar pendente="Salvando…">Salvar textos</Enviar>
        {estado && !estado.ok && <FieldError>{estado.mensagem}</FieldError>}
      </CardFooter>
    </form>
  );
}
