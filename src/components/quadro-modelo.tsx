"use client";

import { useState } from "react";

import { Caixa } from "@/components/blocos";
import { Opcoes } from "@/components/escolhas";
import { cn } from "@/lib/utils";

/** A página do modelo num quadro que rola, no tamanho do computador ou do celular. */
export function QuadroModelo({ src, versao }: { src: string; /** Muda quando o modelo é salvo: a página recarrega. */ versao: string }) {
  const [tela, setTela] = useState("computador");
  return (
    <Caixa
      rente
      titulo="Como fica"
      acoes={
        <Opcoes
          aria-label="Tamanho da tela"
          valor={tela}
          aoMudar={setTela}
          opcoes={[
            { valor: "computador", rotulo: "Computador" },
            { valor: "celular", rotulo: "Celular" },
          ]}
        />
      }
    >
      <div className={cn("quadro-pagina h-[70dvh]", tela === "celular" && "quadro-celular")}>
        <iframe key={versao} src={src} title="Como o modelo fica com dados de exemplo" sandbox="allow-scripts" />
      </div>
    </Caixa>
  );
}
