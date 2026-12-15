"use client";

import { useContext } from "react";

import { criarChave } from "@/acoes/material";
import { Copiar, Enviar, Fechavel, useFormulario } from "@/components/cliente";
import { Campo } from "@/components/ui";

/** Pede quem vai usar e mostra a chave uma vez só. */
export function ChaveNova() {
  const { ref, estado, despachar } = useFormulario(criarChave);
  const fechar = useContext(Fechavel);
  const chave = estado?.dados?.chave as string | undefined;
  if (chave)
    return (
      <div role="status">
        <p className="text-[15px] font-medium">Copie a chave agora</p>
        <p className="mt-0.5 text-[14px] text-tinta-3">Depois de fechar, ela não aparece de novo.</p>
        <code className="codigo mt-3 block whitespace-normal [overflow-wrap:anywhere]">{chave}</code>
        <div className="mt-4 flex flex-wrap gap-2">
          <Copiar texto={chave} rotulo="Copiar chave" className="btn btn-acao" />
          {fechar && (
            <button type="button" className="btn btn-linha" onClick={fechar}>
              Já guardei
            </button>
          )}
        </div>
      </div>
    );
  return (
    <form ref={ref} action={despachar} className="flex flex-col gap-4">
      <Campo rotulo="Quem vai usar" dica="Este nome aparece no histórico de tudo que o programa fizer.">
        <input name="nome" className="campo" placeholder="Ex.: Claude Code" maxLength={60} autoComplete="off" required />
      </Campo>
      <Enviar className="btn btn-acao self-start">Criar chave</Enviar>
      {estado && !estado.ok && (
        <p role="alert" className="text-[14px] text-erro">
          {estado.mensagem}
        </p>
      )}
    </form>
  );
}
