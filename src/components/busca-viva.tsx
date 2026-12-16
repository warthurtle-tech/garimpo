"use client";

import { SearchIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

/** Busca que filtra enquanto você digita: guarda o texto no endereço e o servidor refaz a lista. */
export function BuscaViva({ rotulo, nome = "q", className }: { rotulo: string; nome?: string; className?: string }) {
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
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        procurar(texto, true);
      }}
    >
      <InputGroup>
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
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
        />
      </InputGroup>
    </form>
  );
}
