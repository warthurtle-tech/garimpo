"use client";

import type { EscolhaIa } from "@/lib/sites/assinaturas";
import type { SituacaoSites } from "@/lib/sites/montador";

/** Qual assinatura monta: dividir sozinho ou uma delas. Some quando só há uma opção. */
export function EscolherIa({ ias, valor, aoMudar, desligado }: { ias: SituacaoSites["ias"]; valor: EscolhaIa; aoMudar: (v: EscolhaIa) => void; desligado?: boolean }) {
  if (ias.length < 2) return null;
  return (
    <select value={valor} onChange={(e) => aoMudar(e.target.value as EscolhaIa)} disabled={desligado} aria-label="Qual IA monta o site" className="campo h-[38px] w-auto py-0 pr-8 text-[14px]">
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
