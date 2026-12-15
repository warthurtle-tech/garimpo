"use client";

import Link from "next/link";
import { useState } from "react";

import { Enviar } from "@/components/cliente";
import { Campo } from "@/components/ui";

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
      <p className="text-[14px] text-tinta-2">
        Nenhum modelo ainda.{" "}
        <Link href="/previas/modelos/novo" className="link">
          Importar um modelo
        </Link>
      </p>
    );
  return (
    <div className="flex flex-col gap-4">
      <Campo rotulo="Modelo">
        <select name="modeloId" value={id} onChange={(e) => setId(e.target.value)} className="campo">
          {modelos.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nome}
            </option>
          ))}
        </select>
      </Campo>
      {m?.extras.map((v) => (
        <Campo key={v} rotulo={legivel(v)}>
          <input name={`v_${v}`} className="campo" />
        </Campo>
      ))}
      <div>
        <Enviar pendente="Gerando…">Gerar prévia</Enviar>
      </div>
    </div>
  );
}
