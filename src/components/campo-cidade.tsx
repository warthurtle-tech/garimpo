"use client";

import { useEffect, useMemo, useState, type ComponentProps } from "react";

import { Autocomplete, AutocompleteContent, AutocompleteInput, AutocompleteItem } from "@/components/ui/autocomplete";

const CAPITAIS = new Set(["Rio Branco|AC", "Maceió|AL", "Macapá|AP", "Manaus|AM", "Salvador|BA", "Fortaleza|CE", "Brasília|DF", "Vitória|ES", "Goiânia|GO", "São Luís|MA", "Cuiabá|MT", "Campo Grande|MS", "Belo Horizonte|MG", "Belém|PA", "João Pessoa|PB", "Curitiba|PR", "Recife|PE", "Teresina|PI", "Rio de Janeiro|RJ", "Natal|RN", "Porto Alegre|RS", "Porto Velho|RO", "Boa Vista|RR", "Florianópolis|SC", "São Paulo|SP", "Aracaju|SE", "Palmas|TO"]);

/** Cidades grandes (acima de ~300 mil hab.): aparecem primeiro. */
const GRANDES = new Set(["Guarulhos|SP", "Campinas|SP", "São Gonçalo|RJ", "Duque de Caxias|RJ", "Nova Iguaçu|RJ", "São Bernardo do Campo|SP", "Santo André|SP", "Osasco|SP", "Jaboatão dos Guararapes|PE", "São José dos Campos|SP", "Ribeirão Preto|SP", "Uberlândia|MG", "Sorocaba|SP", "Contagem|MG", "Feira de Santana|BA", "Joinville|SC", "Juiz de Fora|MG", "Londrina|PR", "Aparecida de Goiânia|GO", "Serra|ES", "Niterói|RJ", "Ananindeua|PA", "Belford Roxo|RJ", "Caxias do Sul|RS", "Campos dos Goytacazes|RJ", "São João de Meriti|RJ", "Vila Velha|ES", "Mauá|SP", "São José do Rio Preto|SP", "Mogi das Cruzes|SP", "Santos|SP", "Betim|MG", "Diadema|SP", "Jundiaí|SP", "Campina Grande|PB", "Maringá|PR", "Montes Claros|MG", "Piracicaba|SP", "Carapicuíba|SP", "Olinda|PE", "Cariacica|ES", "Bauru|SP", "Rio Verde|GO", "Anápolis|GO", "Vitória da Conquista|BA", "Caucaia|CE", "Canoas|RS", "Ponta Grossa|PR", "Pelotas|RS", "Blumenau|SC", "Franca|SP", "Paulista|PE", "Uberaba|MG", "Petrolina|PE", "Cascavel|PR", "Guarujá|SP", "Ribeirão das Neves|MG", "Praia Grande|SP", "Taubaté|SP", "Limeira|SP", "Santarém|PA", "Camaçari|BA", "Suzano|SP", "Governador Valadares|MG", "Petrópolis|RJ", "Mossoró|RN", "Taboão da Serra|SP", "Várzea Grande|MT", "São José dos Pinhais|PR", "Gravataí|RS", "Volta Redonda|RJ", "Juazeiro do Norte|CE", "Imperatriz|MA", "Foz do Iguaçu|PR", "São José|SC", "Palhoça|SC", "Itajaí|SC", "Chapecó|SC", "Barueri|SP", "Sumaré|SP", "São Carlos|SP", "Indaiatuba|SP", "Americana|SP", "Marília|SP", "Presidente Prudente|SP", "Araraquara|SP", "Hortolândia|SP", "Valinhos|SP", "Atibaia|SP", "Arapiraca|AL", "Caruaru|PE", "Dourados|MS", "Novo Hamburgo|RS", "Santa Maria|RS", "Passo Fundo|RS", "Ipatinga|MG", "Sete Lagoas|MG", "Divinópolis|MG", "Itaquaquecetuba|SP", "Embu das Artes|SP", "Cotia|SP", "Macaé|RJ", "Cabo Frio|RJ", "Angra dos Reis|RJ", "Nova Friburgo|RJ", "Parnamirim|RN", "Lauro de Freitas|BA", "Itabuna|BA", "Ilhéus|BA", "Juazeiro|BA", "Marabá|PA", "Parauapebas|PA", "Sobral|CE", "Maracanaú|CE", "Rondonópolis|MT", "Sinop|MT", "Balneário Camboriú|SC", "Criciúma|SC", "Lages|SC", "Guarapuava|PR", "Colombo|PR", "Toledo|PR"]);

let cache: Promise<string[]> | null = null;
const carregar = () => (cache ??= fetch("/cidades-br.json").then((r) => r.json() as Promise<string[]>).catch(() => ((cache = null), [])));
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Campo de cidade com as 5.570 cidades do Brasil (IBGE): filtra enquanto digita,
 * setas + Enter escolhem. Sai no formato "Campinas, SP". Texto livre também vale.
 */
export function CampoCidade({ name = "cidade", valor, aoMudar, placeholder = "Cidade", ...campo }: Omit<ComponentProps<typeof AutocompleteInput>, "value" | "defaultValue" | "onChange" | "render"> & { valor?: string; aoMudar?: (v: string) => void }) {
  const [texto, setTexto] = useState(valor ?? "");
  const [lista, setLista] = useState<string[]>([]);

  useEffect(() => {
    if (valor !== undefined) setTexto(valor);
  }, [valor]);

  const opcoes = useMemo(() => {
    const q = norm(texto.split(",")[0]);
    const uf = texto.includes(",") ? texto.split(",")[1].trim().toUpperCase() : "";
    if (q.length < 2 || !lista.length) return [];
    // Cidade e estado já escritos por inteiro: a lista fecha e o Enter já busca.
    if (lista.some((c) => c.replace("|", ", ") === texto.trim())) return [];
    const comeca: string[] = [];
    const contem: string[] = [];
    for (const c of lista) {
      const [nome, sigla] = c.split("|");
      if (uf && !sigla.startsWith(uf)) continue;
      const n = norm(nome);
      if (n.startsWith(q)) comeca.push(c);
      else if (n.includes(q)) contem.push(c);
    }
    const peso = (c: string) => (norm(c.split("|")[0]) === q ? 0 : CAPITAIS.has(c) ? 1 : GRANDES.has(c) ? 2 : 3);
    comeca.sort((a, b) => peso(a) - peso(b) || a.length - b.length);
    return [...comeca, ...contem].slice(0, 8);
  }, [texto, lista]);

  return (
    <Autocomplete
      items={opcoes}
      mode="none"
      autoHighlight
      value={texto}
      itemToStringValue={(c: string) => c.replace("|", ", ")}
      onValueChange={(v) => {
        setTexto(v);
        aoMudar?.(v);
      }}
    >
      <AutocompleteInput {...campo} name={name} placeholder={placeholder} autoComplete="off" onFocus={() => void carregar().then(setLista)} />
      <AutocompleteContent>
        {(c: string) => {
          const [nome, uf] = c.split("|");
          return (
            <AutocompleteItem key={c} value={c}>
              <span className="min-w-0 truncate">{nome}</span>
              <span className="text-muted-foreground">{uf}</span>
            </AutocompleteItem>
          );
        }}
      </AutocompleteContent>
    </Autocomplete>
  );
}
