"use client";

import { useState } from "react";

/** Arraste um .html ou cole o código. O arquivo é lido aqui mesmo e vai no campo "html". */
export function ImportarHtml() {
  const [html, setHtml] = useState("");
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [sobre, setSobre] = useState(false);
  const ler = async (f: File | undefined) => {
    if (!f) return;
    setArquivo(f.name);
    setHtml(await f.text());
  };
  return (
    <div>
      <p className="mb-1.5 text-[14px] font-medium">Página</p>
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
        className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border border-dashed px-4 py-8 text-center transition-[border-color,background-color] duration-[120ms] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foco ${sobre ? "border-info bg-info-suave" : "border-linha-forte hover:border-tinta-3"}`}
      >
        <span className="text-[15px] font-medium [overflow-wrap:anywhere]">{arquivo ?? "Escolher o arquivo .html"}</span>
        <span className="text-[13px] text-tinta-3">{arquivo ? "Clique ou arraste outro para trocar." : "Ou arraste até aqui. Um arquivo só, até 2 MB."}</span>
        <input type="file" accept=".html,.htm,text/html" className="sr-only" onChange={(e) => void ler(e.target.files?.[0])} />
      </label>
      <details className="mt-3 text-[14px]" open={!arquivo && html.length > 0}>
        <summary className="toque w-fit text-tinta-2 hover:text-tinta">Colar o código em vez do arquivo</summary>
        <textarea name="html" value={html} onChange={(e) => setHtml(e.target.value)} rows={10} className="campo mt-2 font-mono text-[13px]" placeholder="<!doctype html>…" spellCheck={false} aria-label="Código da página" />
      </details>
    </div>
  );
}
