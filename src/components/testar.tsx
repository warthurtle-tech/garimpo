"use client";

import { useState, useTransition } from "react";

import { testarConexao } from "@/acoes/conexoes";
import { DoisTextos, Esperando, SEM_RESPOSTA } from "@/components/cliente";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Testa as chaves guardadas, sem salvar nada. */
export function BotaoTestar({ grupo, provedor }: { grupo: string; provedor: string }) {
  const [r, setR] = useState<{ ok: boolean; mensagem?: string } | null>(null);
  const [rodando, iniciar] = useTransition();
  return (
    <>
      <Button
        variant="outline"
        disabled={rodando}
        onClick={() =>
          iniciar(async () => {
            setR(null);
            setR(await testarConexao(grupo, provedor).catch(() => ({ ok: false, mensagem: SEM_RESPOSTA })));
          })
        }
      >
        <DoisTextos um="Testar agora" outro={<Esperando texto="Testando…" />} trocado={rodando} />
      </Button>
      <p role="status" className={cn("w-full wrap-anywhere empty:hidden", r?.ok ? "text-success" : "text-destructive")}>
        {r?.mensagem}
      </p>
    </>
  );
}
