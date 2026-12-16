"use client";

import { useState } from "react";

import { novoItemLista } from "@/acoes/material";
import { Campo } from "@/components/blocos";
import { Enviar, Form } from "@/components/cliente";
import { Opcoes } from "@/components/escolhas";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const TIPOS = [
  { valor: "PALAVRA", rotulo: "Palavra ou frase" },
  { valor: "REGRA", rotulo: "Regra de escrita" },
  { valor: "REGEX", rotulo: "Padrão" },
];
const CAMPO: Record<string, { rotulo: string; dica: string }> = {
  PALAVRA: { rotulo: "Palavra ou frase que não pode sair", dica: "Maiúsculas e acentos não importam." },
  REGRA: { rotulo: "O que a IA deve seguir", dica: "Ex.: nunca prometa resultado com número." },
  REGEX: { rotulo: "Expressão regular", dica: "Para quem programa: pega textos parecidos." },
};

/** Mais um item da lista negra. O tipo escolhido muda o nome e a dica do campo. */
export function NovoTermo() {
  const [tipo, setTipo] = useState("PALAVRA");
  return (
    <Form acao={novoItemLista} fecharAoSalvar>
      <FieldSet className="gap-0">
        <FieldLegend variant="label">O que é</FieldLegend>
        <Opcoes name="tipo" aria-label="O que é" opcoes={TIPOS} valor={tipo} aoMudar={setTipo} />
      </FieldSet>
      <Campo rotulo={CAMPO[tipo]!.rotulo} dica={CAMPO[tipo]!.dica}>
        <Input name="termo" maxLength={500} required autoComplete="off" />
      </Campo>
      {tipo === "PALAVRA" && (
        <Campo rotulo="Trocar por (opcional)" dica="Aparece como sugestão no aviso.">
          <Input name="substituicao" maxLength={200} autoComplete="off" />
        </Campo>
      )}
      <Campo rotulo="Por quê (opcional)">
        <Input name="motivo" maxLength={300} placeholder="Ex.: parece propaganda" />
      </Campo>
      <Enviar>Adicionar</Enviar>
    </Form>
  );
}
