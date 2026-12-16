"use client";

import { useState } from "react";

import { Campo } from "@/components/blocos";
import { Alternativas, Escolha } from "@/components/escolhas";
import { Input } from "@/components/ui/input";
import { ETAPAS, MOTIVOS } from "@/lib/etapas";

/** A etapa nova e o que ela pede: o motivo ao descartar, o valor ao fechar. */
export function CamposEtapa({ etapa: atual, motivo, valor }: { etapa: string; motivo: string | null; valor: string }) {
  const [etapa, setEtapa] = useState(atual);
  return (
    <>
      <Alternativas name="etapa" aria-label="Etapa" valor={etapa} aoMudar={setEtapa} opcoes={ETAPAS.map((e) => ({ valor: e.id, rotulo: e.nome, dica: e.dica }))} />
      {etapa === "DESCARTADO" && (
        <Campo rotulo="Motivo">
          <Escolha name="motivo" padrao={motivo ?? ""} opcoes={[{ valor: "", rotulo: "Sem motivo" }, ...MOTIVOS.map((m) => ({ valor: m.id, rotulo: m.nome }))]} />
        </Campo>
      )}
      {etapa === "FECHADO" && (
        <Campo rotulo="Valor pago (R$)">
          <Input name="valor" placeholder="497,00" inputMode="decimal" defaultValue={valor} className="tabular-nums" />
        </Campo>
      )}
    </>
  );
}
