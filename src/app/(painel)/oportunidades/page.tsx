import { BotaoLink, Cabecalho, Vazio } from "@/components/blocos";
import { PainelOportunidades } from "@/components/painel-oportunidades";
import { configOferta } from "@/lib/config";
import { pesoDoSite } from "@/lib/oferta";
import { carregarOportunidades } from "@/lib/oportunidades";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Oportunidades" };
export const dynamic = "force-dynamic";

export default async function Oportunidades() {
  await exigirUsuario();
  const [{ pistas, buscas, total, cortado }, oferta] = await Promise.all([carregarOportunidades(), configOferta()]);
  if (!pistas.length)
    return (
      <>
        <Cabecalho titulo="Oportunidades" />
        <Vazio
          titulo="Nenhum lugar ainda"
          texto="Tudo o que o Rastro achar fica guardado aqui, na lista e no mapa, mesmo o que você não pôs na esteira."
          acao={<BotaoLink href="/rastro">Fazer a primeira busca</BotaoLink>}
        />
      </>
    );
  return <PainelOportunidades pistas={pistas} buscas={buscas} total={total} cortado={cortado} pesoSite={pesoDoSite(oferta.tipo)} />;
}
