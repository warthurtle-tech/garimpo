import Link from "next/link";

import { Aviso, BotaoLink, Cabecalho } from "@/components/blocos";
import { BuscaRastro } from "@/components/busca-rastro";
import { db } from "@/lib/db";
import { fontesLigadas } from "@/lib/rastro";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Rastro" };

export default async function Rastro() {
  await exigirUsuario();
  const [fontes, achados] = await Promise.all([fontesLigadas(), db.achado.count()]);
  return (
    <div className="max-w-225">
      <Cabecalho
        titulo="Rastro"
        sub="Acha negócios por tipo e cidade. Tudo o que aparecer fica guardado em Oportunidades."
        acoes={
          achados > 0 && (
            <BotaoLink href="/oportunidades" variant="outline">
              Ver os {achados.toLocaleString("pt-BR")} já achados
            </BotaoLink>
          )
        }
      />
      {!fontes.length && (
        <Aviso tipo="alerta" className="mb-5">
          Nenhum lugar de busca está ligado.{" "}
          <Link href="/conexoes?g=rastro">
            Ligar o OpenStreetMap, que é grátis
          </Link>
        </Aviso>
      )}
      <BuscaRastro fontes={fontes.map((f) => f.id)} />
    </div>
  );
}
