"use client";

import { useEffect } from "react";

import { TelaAviso } from "@/components/tela-aviso";

export default function Erro({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <TelaAviso
      titulo="Esta tela não abriu"
      texto="Algo falhou ao buscar os dados. Nada foi perdido. Se continuar, veja o registro do servidor."
      acao={
        <button type="button" className="btn btn-acao" onClick={() => retry()}>
          Tentar de novo
        </button>
      }
    />
  );
}
