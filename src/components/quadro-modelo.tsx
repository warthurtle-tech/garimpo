"use client";

import { useState } from "react";

/** A página do modelo num quadro que rola, no tamanho do computador ou do celular. */
export function QuadroModelo({ src, versao }: { src: string; /** Muda quando o modelo é salvo: a página recarrega. */ versao: string }) {
  const [celular, setCelular] = useState(false);
  return (
    <section className="caixa overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-linha py-2 pl-4 pr-2 sm:pl-5">
        <h2 className="text-[15px]">Como fica</h2>
        <div className="segmento" role="group" aria-label="Tamanho da tela">
          <button type="button" aria-pressed={!celular} onClick={() => setCelular(false)}>
            Computador
          </button>
          <button type="button" aria-pressed={celular} onClick={() => setCelular(true)}>
            Celular
          </button>
        </div>
      </header>
      <div className={`quadro-pagina h-[70dvh] ${celular ? "quadro-celular" : ""}`}>
        <iframe key={versao} src={src} title="Como o modelo fica com dados de exemplo" sandbox="allow-scripts" />
      </div>
    </section>
  );
}
