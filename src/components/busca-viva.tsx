"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/** Busca que filtra enquanto você digita: guarda o texto no endereço e o servidor refaz a lista. */
export function BuscaViva({ rotulo, nome = "q", className = "" }: { rotulo: string; nome?: string; className?: string }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [texto, setTexto] = useState(params.get(nome) ?? "");
  const [indo, iniciar] = useTransition();
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(espera.current), []);

  const procurar = (t: string, ja = false) => {
    clearTimeout(espera.current);
    espera.current = setTimeout(
      () => {
        const p = new URLSearchParams(params);
        if (t.trim()) p.set(nome, t.trim());
        else p.delete(nome);
        iniciar(() => router.replace(p.size ? `${caminho}?${p}` : caminho, { scroll: false }));
      },
      ja ? 0 : 250,
    );
  };

  return (
    <form
      role="search"
      className={`relative ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        procurar(texto, true);
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" strokeWidth={1.8} aria-hidden />
      <input
        type="search"
        enterKeyHint="search"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          procurar(e.target.value);
        }}
        placeholder={rotulo}
        aria-label={rotulo}
        aria-busy={indo}
        className="campo h-9 pl-9 text-[14px] pointer-coarse:h-11 pointer-coarse:text-[16px]"
      />
    </form>
  );
}
