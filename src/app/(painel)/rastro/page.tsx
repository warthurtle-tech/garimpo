import Link from "next/link";

import { BuscaRastro } from "@/components/busca-rastro";
import { Aviso, Cabecalho } from "@/components/blocos";
import { db } from "@/lib/db";
import { fontesLigadas } from "@/lib/rastro";

export const metadata = { title: "Rastro" };

export default async function Rastro() {
  const [fontes, achados] = await Promise.all([fontesLigadas(), db.achado.count()]);
  return (
    <div className="mx-auto max-w-[900px]">
      <Cabecalho
        titulo="Rastro"
        sub="Acha negócios por tipo e cidade. Tudo o que aparecer fica guardado em Oportunidades."
        acoes={
          achados > 0 && (
            <Link href="/oportunidades" className="btn btn-linha">
              Ver os {achados.toLocaleString("pt-BR")} já achados
            </Link>
          )
        }
      />
      {!fontes.length && (
        <Aviso tipo="alerta" className="mb-5">
          Nenhum lugar de busca está ligado.{" "}
          <Link href="/conexoes?g=rastro" className="underline underline-offset-2">
            Ligar o OpenStreetMap, que é grátis
          </Link>
        </Aviso>
      )}
      <BuscaRastro fontes={fontes.map((f) => f.id)} />
    </div>
  );
}
