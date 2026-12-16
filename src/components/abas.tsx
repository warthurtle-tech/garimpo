"use client";

import Link from "next/link";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";

import { toggleVariants } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

/**
 * Tira que rola para o lado quando não cabe. O item focado (ou o que está escolhido,
 * ao abrir a tela) aparece inteiro, sem mexer no resto da página.
 */
export function Faixa({ className, children, ...props }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const faixa = ref.current;
    if (!faixa) return;
    const mostrar = (item: Element | null, modo: ScrollBehavior) => {
      if (!item || !faixa.contains(item)) return;
      const f = faixa.getBoundingClientRect();
      const i = item.getBoundingClientRect();
      const folga = 24;
      if (i.left < f.left + folga) faixa.scrollBy({ left: i.left - f.left - folga, behavior: modo });
      else if (i.right > f.right - folga) faixa.scrollBy({ left: i.right - f.right + folga, behavior: modo });
    };
    mostrar(faixa.querySelector("[aria-current]:not([aria-current=false]),[aria-pressed=true]"), "instant");
    const aoFocar = (e: FocusEvent) => mostrar(e.target as Element, "smooth");
    faixa.addEventListener("focusin", aoFocar);
    return () => faixa.removeEventListener("focusin", aoFocar);
  }, []);
  return (
    <div ref={ref} className={cn("flex max-w-full overflow-x-auto overscroll-x-contain no-scrollbar", className)} {...props}>
      {children}
    </div>
  );
}

export type Aba = { id: string; href: string; rotulo: ReactNode; conta?: number };

/** Trocar de vista dentro da mesma tela, por link: o endereço guarda a escolha. */
export function Abas({ itens, atual, nome, className }: { itens: Aba[]; atual: string; nome: string; className?: string }) {
  return (
    <nav aria-label={nome} className={cn("flex max-w-full", className)}>
      <Faixa className="w-fit gap-0.5 rounded-lg bg-accent p-[3px]">
        {itens.map((i) => (
          <Link
            key={i.id}
            href={i.href}
            aria-current={i.id === atual ? "page" : undefined}
            className={cn(
              toggleVariants({ variant: "segment", size: "sm" }),
              "shrink-0 focus-visible:ring-inset aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm dark:aria-[current=page]:border-input dark:aria-[current=page]:bg-input/30",
            )}
          >
            {i.rotulo}
            {i.conta !== undefined && <span className="font-normal text-muted-foreground tabular-nums">{i.conta}</span>}
          </Link>
        ))}
      </Faixa>
    </nav>
  );
}
