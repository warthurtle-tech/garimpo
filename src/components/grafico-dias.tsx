"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";

export type DiaGasto = { /** 2026-12-14 */ dia: string; total: number; partes: { nome: string; valor: number }[] };

const reais = (n: number) => (n > 0 && n < 0.01 ? "menos de R$ 0,01" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const curta = (dia: string) => dia.split("-").slice(1).reverse().join("/");
const longa = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" });

/** De quanto em quanto marcar a altura: 1, 2 ou 5 vezes uma potência de dez, com duas ou três marcas. */
function passo(maior: number) {
  const bruto = maior / 3;
  const base = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 5, 10].map((m) => m * base).find((p) => p >= bruto)!;
}

/** Uma coluna por dia. O valor aparece ao passar o mouse, tocar ou andar com as setas. */
export function GraficoDias({ dias }: { dias: DiaGasto[] }) {
  const id = useId();
  const [em, setEm] = useState<number | null>(null);
  const maior = Math.max(...dias.map((d) => d.total));
  if (maior <= 0) return <p className="text-muted-foreground">Nenhum gasto no período.</p>;

  const p = passo(maior);
  const topo = Math.ceil(maior / p - 1e-9) * p;
  const marcas = Array.from({ length: Math.round(topo / p) }, (_, i) => (i + 1) * p).reverse();
  const casas = p < 0.1 ? 2 : p < 1 ? 1 : 0;
  const rotulos = dias.length <= 10 ? dias.map((_, i) => i) : [0, Math.floor((dias.length - 1) / 2), dias.length - 1];
  const n = dias.length;
  const d = em === null ? null : dias[em];
  const centro = em === null ? 0 : ((em + 0.5) / n) * 100;

  const apontar = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setEm(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };
  const tecla = (e: KeyboardEvent) => {
    const anda = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (anda) setEm((i) => Math.min(n - 1, Math.max(0, (i ?? (anda > 0 ? -1 : n)) + anda)));
    else if (e.key === "Home") setEm(0);
    else if (e.key === "End") setEm(n - 1);
    else if (e.key === "Escape") setEm(null);
    else return;
    e.preventDefault();
  };

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
      <div className="tabular-nums relative w-max min-w-8 text-right text-xs text-muted-foreground" aria-hidden>
        <span className="invisible">{marcas[0]!.toLocaleString("pt-BR", { minimumFractionDigits: casas })}</span>
        {marcas.map((m) => (
          <span key={m} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - m / topo) * 100}%` }}>
            {m.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}
          </span>
        ))}
        <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
      </div>
      <div
        tabIndex={0}
        role="group"
        aria-label="Gasto por dia em reais. Use as setas para ver cada dia."
        aria-describedby={d ? id : undefined}
        className="relative h-40 cursor-default rounded-sm border-b border-input outline-offset-4"
        onPointerMove={apontar}
        onPointerDown={apontar}
        onPointerLeave={(e) => e.pointerType === "mouse" && setEm(null)}
        onKeyDown={tecla}
        onBlur={() => setEm(null)}
      >
        {marcas.map((m) => (
          <span key={m} className="absolute inset-x-0 border-t border-border" style={{ top: `${(1 - m / topo) * 100}%` }} />
        ))}
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {dias.map((x, i) => (
            <span key={x.dia} className={`mx-auto min-h-px w-full max-w-6 rounded-t-[4px] ${x.total ? "bg-info" : ""} ${em !== null && em !== i ? "opacity-45" : ""}`} style={{ height: `${(x.total / topo) * 100}%` }} />
          ))}
        </div>
        {d && (
          <div id={id} role="status" className="pointer-events-none absolute bottom-full z-10 mb-2 w-max max-w-full rounded-lg border border-border bg-card px-3 py-2 shadow-[var(--sombra-alta)]" style={{ left: `${centro}%`, transform: `translateX(-${centro}%)` }}>
            <p className="text-muted-foreground first-letter:uppercase">{longa(d.dia)}</p>
            <p className="tabular-nums font-medium">{reais(d.total)}</p>
            {d.partes.length > 1 &&
              d.partes.map((x) => (
                <p key={x.nome} className="tabular-nums flex justify-between gap-4 text-foreground/80">
                  <span>{x.nome}</span>
                  <span>{reais(x.valor)}</span>
                </p>
              ))}
          </div>
        )}
      </div>
      <div className="tabular-nums relative col-start-2 mt-1.5 h-4 text-xs text-muted-foreground" aria-hidden>
        {rotulos.map((i, k) => (
          <span key={i} className={`absolute ${k === 0 ? "" : k === rotulos.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${k === 0 ? 0 : k === rotulos.length - 1 ? 100 : ((i + 0.5) / n) * 100}%` }}>
            {i === n - 1 ? "hoje" : curta(dias[i]!.dia)}
          </span>
        ))}
      </div>
    </div>
  );
}
