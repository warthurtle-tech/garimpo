"use client";

import { useState, type ComponentProps } from "react";

import { Autocomplete, AutocompleteContent, AutocompleteInput, AutocompleteItem } from "@/components/ui/autocomplete";

/** Campo de texto com os valores mais comuns numa lista. Quem precisa de outro digita por cima. */
export function CampoSugestoes({ padrao = "", sugestoes, ...campo }: Omit<ComponentProps<typeof AutocompleteInput>, "value" | "defaultValue" | "onChange" | "render"> & { padrao?: string; sugestoes: string[] }) {
  const [texto, setTexto] = useState(padrao);
  const [antes, setAntes] = useState(padrao);
  if (antes !== padrao) {
    setAntes(padrao);
    setTexto(padrao);
  }
  return (
    <Autocomplete items={sugestoes} mode="none" openOnInputClick value={texto} onValueChange={setTexto}>
      <AutocompleteInput {...campo} autoComplete="off" />
      <AutocompleteContent>
        {(x: string) => (
          <AutocompleteItem key={x} value={x}>
            {x}
          </AutocompleteItem>
        )}
      </AutocompleteContent>
    </Autocomplete>
  );
}
