"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { salvarTrocas } from "@/acoes/material";
import { Enviar, useFormulario } from "@/components/cliente";

type Texto = { texto: string; onde: string; sugestao: string | null };

/** Cada texto achado na página e o dado do cliente que entra no lugar dele. */
export function TextosModelo({ id, lista, campos, escolhidos }: { id: string; lista: Texto[]; campos: { id: string; rotulo: string }[]; escolhidos: Record<string, string> }) {
  const router = useRouter();
  const { ref, estado, despachar } = useFormulario(salvarTrocas.bind(null, id));
  const [para, setPara] = useState(escolhidos);
  useEffect(() => {
    if (estado?.ok) router.refresh();
  }, [estado, router]);
  const sugeridos = lista.filter((c) => c.sugestao && !para[c.texto]);
  const nome = (campo: string) => campos.find((c) => c.id === campo)?.rotulo ?? campo;
  return (
    <form ref={ref} action={despachar}>
      {sugeridos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-muted px-4 py-2.5 sm:px-5">
          <p>{sugeridos.length === 1 ? "1 texto parece ser dado do cliente." : `${sugeridos.length} textos parecem ser dados do cliente.`}</p>
          <button type="button" className="btn btn-linha btn-sm" onClick={() => setPara((p) => ({ ...p, ...Object.fromEntries(sugeridos.map((c) => [c.texto, c.sugestao!])) }))}>
            Usar as sugestões
          </button>
        </div>
      )}
      <ul className="divide-y divide-border">
        {lista.map((c, i) => (
          <li key={c.texto} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_190px] sm:items-center sm:px-5">
            <input type="hidden" name={`de_${i}`} value={c.texto} />
            <div className="min-w-0">
              <p className="line-clamp-2 wrap-anywhere" title={c.texto}>
                {c.texto}
              </p>
              <p className="text-muted-foreground first-letter:uppercase">
                {c.onde}
                {c.sugestao && !para[c.texto] && `, parece ser: ${nome(c.sugestao)}`}
              </p>
            </div>
            <select name={`para_${i}`} value={para[c.texto] ?? ""} onChange={(e) => setPara((p) => ({ ...p, [c.texto]: e.target.value }))} className="campo" aria-label={`O que entra no lugar de: ${c.texto}`}>
              <option value="">Deixar como está</option>
              {campos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.rotulo}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border px-4 py-3 sm:px-5">
        <Enviar pendente="Salvando…">Salvar textos</Enviar>
        {estado?.mensagem && (
          <p role={estado.ok ? "status" : "alert"} className={`${estado.ok ? "text-success" : "text-destructive"}`}>
            {estado.mensagem}
          </p>
        )}
      </div>
    </form>
  );
}
