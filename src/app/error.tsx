"use client";

import { useEffect } from "react";

import { TelaAviso } from "@/components/tela-aviso";
import { Button } from "@/components/ui/button";

export default function Erro({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <TelaAviso
      titulo="Esta tela não abriu"
      texto="Algo falhou ao buscar os dados. Nada foi perdido. Se continuar, veja o registro do servidor."
      acao={<Button onClick={() => retry()}>Tentar de novo</Button>}
    />
  );
}
