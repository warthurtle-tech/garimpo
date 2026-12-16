"use client";

import { useContext } from "react";

import { criarChave } from "@/acoes/material";
import { Campo } from "@/components/blocos";
import { Copiar, Enviar, Fechavel, useFormulario } from "@/components/cliente";
import { Codigo } from "@/components/codigo";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Pede quem vai usar e mostra a chave uma vez só. */
export function ChaveNova() {
  const { ref, estado, despachar } = useFormulario(criarChave);
  const fechar = useContext(Fechavel);
  const chave = estado?.dados?.chave as string | undefined;
  if (chave)
    return (
      <div role="status" className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <p className="font-medium">Copie a chave agora</p>
          <p className="text-muted-foreground">Depois de fechar, ela não aparece de novo.</p>
        </div>
        <Codigo quebra>{chave}</Codigo>
        <div className="flex flex-wrap gap-2">
          <Copiar texto={chave} rotulo="Copiar chave" variant="default" size="default" />
          {fechar && (
            <Button variant="outline" onClick={fechar}>
              Já guardei
            </Button>
          )}
        </div>
      </div>
    );
  return (
    <form ref={ref} action={despachar}>
      <FieldGroup>
        <Campo rotulo="Quem vai usar" dica="Este nome aparece no histórico de tudo que o programa fizer.">
          <Input name="nome" placeholder="Ex.: Claude Code" maxLength={60} autoComplete="off" required />
        </Campo>
        <Enviar className="self-start">Criar chave</Enviar>
        {estado && !estado.ok && <FieldError>{estado.mensagem}</FieldError>}
      </FieldGroup>
    </form>
  );
}
