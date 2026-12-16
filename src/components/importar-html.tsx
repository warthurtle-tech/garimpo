"use client";

import { useId, useState } from "react";

import { Recolhido } from "@/components/gaveta";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Arraste um .html ou cole o código. O arquivo é lido aqui mesmo e vai no campo "html". */
export function ImportarHtml() {
  const id = useId();
  const [html, setHtml] = useState("");
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [sobre, setSobre] = useState(false);
  const ler = async (f: File | undefined) => {
    if (!f) return;
    setArquivo(f.name);
    setHtml(await f.text());
  };
  return (
    <Field>
      <FieldLabel htmlFor={id}>Página</FieldLabel>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setSobre(true);
        }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSobre(false);
          void ler(e.dataTransfer.files[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border border-dashed border-input px-4 py-8 text-center transition-colors hover:bg-muted has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
          sobre && "border-ring bg-muted",
        )}
      >
        <span className="font-medium wrap-anywhere">{arquivo ?? "Escolher o arquivo .html"}</span>
        <span className="text-muted-foreground">{arquivo ? "Clique ou arraste outro para trocar." : "Ou arraste até aqui. Um arquivo só, até 2 MB."}</span>
        <input id={id} type="file" accept=".html,.htm,text/html" className="sr-only" onChange={(e) => void ler(e.target.files?.[0])} />
      </label>
      <Recolhido abrir="Colar o código em vez do arquivo" fechar="Esconder o código" manter>
        <Textarea name="html" value={html} onChange={(e) => setHtml(e.target.value)} className="max-h-100 min-h-50 font-mono" placeholder="<!doctype html>…" spellCheck={false} aria-label="Código da página" />
      </Recolhido>
    </Field>
  );
}
