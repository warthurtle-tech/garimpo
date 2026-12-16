"use client";

import { Escolha } from "@/components/escolhas";
import type { EscolhaIa } from "@/lib/sites/assinaturas";
import type { SituacaoSites } from "@/lib/sites/montador";

/** Qual assinatura monta: dividir sozinho ou uma delas. Some quando só há uma opção. */
export function EscolherIa({ ias, valor, aoMudar, desligado, size, className }: { ias: SituacaoSites["ias"]; valor: EscolhaIa; aoMudar: (v: EscolhaIa) => void; desligado?: boolean; size?: "sm" | "default"; className?: string }) {
  if (ias.length < 2) return null;
  return (
    <Escolha<EscolhaIa>
      aria-label="Qual IA monta o site"
      valor={valor}
      aoMudar={aoMudar}
      desligada={desligado}
      size={size}
      className={className}
      opcoes={[{ valor: "", rotulo: "Dividir entre as IAs" }, ...ias.map((i) => ({ valor: i.id, rotulo: `${i.nome}${i.travada ? " (parada agora)" : i.parada ? " (quase no limite)" : ""}` }))]}
    />
  );
}
