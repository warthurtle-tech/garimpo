import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Código para copiar ou ler: uma chave, um comando, um endereço. `quebra`: passa para a linha de baixo em vez de rolar. */
export function Codigo({ children, quebra = false, className }: { children: ReactNode; quebra?: boolean; className?: string }) {
  return (
    <pre className={cn("rounded-md border bg-muted px-3.5 py-3 font-mono text-xs leading-relaxed", quebra ? "whitespace-pre-wrap wrap-anywhere" : "overflow-x-auto", className)}>
      <code>{children}</code>
    </pre>
  );
}

/** No meio do texto: um comando, uma pasta, um endereço. */
export function Cod({ children }: { children: ReactNode }) {
  return <code className="rounded-sm bg-muted box-decoration-clone px-1 py-px font-mono text-[0.92em] wrap-anywhere">{children}</code>;
}
