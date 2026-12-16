"use client";

import { unstable_rethrow } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { Switch } from "@/components/ui/switch";

/**
 * Liga/desliga com resposta na hora (a ação roda por trás). A ação recebe o
 * estado novo: clicando várias vezes seguidas, vale o último clique.
 */
export function Interruptor({ ligado, acao, rotulo }: { ligado: boolean; acao: (ligar: boolean) => Promise<void>; rotulo: string }) {
  const [, iniciar] = useTransition();
  const [estado, setEstado] = useOptimistic(ligado);
  const [falhou, setFalhou] = useState(false);
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      {falhou && (
        <span role="alert" className="text-destructive">
          Não salvou
        </span>
      )}
      <Switch
        checked={estado}
        aria-label={rotulo}
        onCheckedChange={(ligar) => {
          setFalhou(false);
          iniciar(async () => {
            setEstado(ligar);
            try {
              await acao(ligar);
            } catch (e) {
              unstable_rethrow(e);
              setFalhou(true);
            }
          });
        }}
      />
    </span>
  );
}
