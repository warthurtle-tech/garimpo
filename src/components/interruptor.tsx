"use client";

import { useOptimistic, useTransition } from "react";

/** Liga/desliga com resposta na hora (a ação roda por trás). */
export function Interruptor({ ligado, acao, rotulo }: { ligado: boolean; acao: () => Promise<void>; rotulo: string }) {
  const [, iniciar] = useTransition();
  const [estado, setEstado] = useOptimistic(ligado);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={estado}
      aria-label={rotulo}
      onClick={() =>
        iniciar(async () => {
          setEstado(!estado);
          await acao();
        })
      }
      // A área de toque passa 10px do desenho.
      className={`relative z-10 h-6 w-10 shrink-0 rounded-full transition-colors duration-150 after:absolute after:-inset-2.5 after:content-[''] ${estado ? "bg-acao" : "bg-linha-forte"}`}
    >
      <span className={`absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full transition-transform duration-150 ease-[var(--curva)] ${estado ? "translate-x-4 bg-acao-texto" : "bg-white"}`} />
    </button>
  );
}
