"use client";

import { useState, useTransition } from "react";

import { testarConexao } from "@/acoes/conexoes";

/** Testa as chaves guardadas, sem salvar nada. */
export function BotaoTestar({ grupo, provedor }: { grupo: string; provedor: string }) {
  const [r, setR] = useState<{ ok: boolean; mensagem?: string } | null>(null);
  const [rodando, iniciar] = useTransition();
  return (
    <>
      <button
        type="button"
        className="btn btn-linha min-w-[120px]"
        disabled={rodando}
        onClick={() =>
          iniciar(async () => {
            setR(null);
            setR(await testarConexao(grupo, provedor).catch(() => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." })));
          })
        }
      >
        {rodando ? "Testando…" : "Testar agora"}
      </button>
      <p role="status" className={`w-full text-[14px] empty:hidden [overflow-wrap:anywhere] ${r?.ok ? "text-ok" : "text-erro"}`}>
        {r?.mensagem}
      </p>
    </>
  );
}
