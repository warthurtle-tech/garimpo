"use client";

import Link from "next/link";
import { useState } from "react";

import { Campo } from "@/components/blocos";
import { Enviar } from "@/components/cliente";
import { Escolha } from "@/components/escolhas";
import { Input } from "@/components/ui/input";

/** "horario_de_abertura" vira "Horario de abertura". */
const legivel = (v: string) => {
  const t = v.replace(/_/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Escolhe o modelo e preenche os campos próprios dele (os do negócio já vêm sozinhos). */
export function CamposPrevia({ modelos }: { modelos: { id: string; nome: string; extras: string[] }[] }) {
  const [id, setId] = useState(modelos[0]?.id ?? "");
  const m = modelos.find((x) => x.id === id);
  if (!modelos.length)
    return (
      <p className="text-foreground/80">
        Nenhum modelo ainda.{" "}
        <Link href="/previas/modelos/novo" className="link">
          Importar um modelo
        </Link>
      </p>
    );
  return (
    <>
      <Campo rotulo="Modelo">
        <Escolha name="modeloId" valor={id} aoMudar={setId} opcoes={modelos.map((x) => ({ valor: x.id, rotulo: x.nome }))} />
      </Campo>
      {m?.extras.map((v) => (
        <Campo key={v} rotulo={legivel(v)}>
          <Input name={`v_${v}`} />
        </Campo>
      ))}
      <Enviar pendente="Gerando…">Gerar prévia</Enviar>
    </>
  );
}
