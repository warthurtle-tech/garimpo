"use client";

import { unstable_rethrow } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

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
        <span role="alert" className="text-[13px] text-erro">
          Não salvou
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={estado}
        aria-label={rotulo}
        onClick={() => {
          setFalhou(false);
          iniciar(async () => {
            setEstado(!estado);
            try {
              await acao(!estado);
            } catch (e) {
              unstable_rethrow(e);
              setFalhou(true);
            }
          });
        }}
        // A área de toque passa 10px do desenho.
        className={`relative z-10 h-6 w-10 shrink-0 rounded-full transition-colors duration-150 after:absolute after:-inset-2.5 after:content-[''] ${estado ? "bg-acao" : "bg-linha-forte"}`}
      >
        <span className={`absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full transition-transform duration-150 ease-[var(--curva)] ${estado ? "translate-x-4 bg-acao-texto" : "bg-white"}`} />
      </button>
    </span>
  );
}
