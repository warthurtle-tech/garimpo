"use client";

import type { EscolhaIa } from "@/lib/sites/assinaturas";
import type { SituacaoSites } from "@/lib/sites/montador";

/** Qual assinatura monta: dividir sozinho ou uma delas. Some quando só há uma opção. */
export function EscolherIa({ ias, valor, aoMudar, desligado, className = "campo-sm w-auto" }: { ias: SituacaoSites["ias"]; valor: EscolhaIa; aoMudar: (v: EscolhaIa) => void; desligado?: boolean; className?: string }) {
  if (ias.length < 2) return null;
  return (
    <select value={valor} onChange={(e) => aoMudar(e.target.value as EscolhaIa)} disabled={desligado} aria-label="Qual IA monta o site" className={`campo ${className}`}>
      <option value="">Dividir entre as IAs</option>
      {ias.map((i) => (
        <option key={i.id} value={i.id}>
          {i.nome}
          {i.travada ? " (parada agora)" : i.parada ? " (quase no limite)" : ""}
        </option>
      ))}
    </select>
  );
}
