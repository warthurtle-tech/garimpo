import Link from "next/link";

/** Cada lugar em que o Garimpo procura negócios, com o nome que aparece na tela. */
export const FONTES: Record<string, string> = {
  rastro: "Google Maps",
  google_places: "Google Places",
  serper: "Serper",
  osm: "OpenStreetMap",
};

export const nomeFonte = (id: string) => FONTES[id] ?? id;

/** "A, B e C" */
export const juntar = (itens: string[]) => new Intl.ListFormat("pt-BR").format(itens);

/** Onde a busca procura, em uma linha, com o caminho para ligar mais. */
export function LinhaFontes({ ligadas }: { ligadas: string[] }) {
  const faltam = Object.keys(FONTES).filter((id) => !ligadas.includes(id));
  return (
    <p className="text-[13px] text-tinta-3">
      Procura em {juntar(ligadas.map(nomeFonte))}
      {ligadas.length > 1 && " ao mesmo tempo e junta os repetidos"}.{" "}
      {faltam.length > 0 && (
        <Link href="/conexoes?g=rastro" className="link">
          {ligadas.includes("rastro") ? "Ver outras fontes" : "Ligar o Google Maps"}
        </Link>
      )}
    </p>
  );
}
