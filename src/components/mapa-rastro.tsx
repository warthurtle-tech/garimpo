"use client";

import { LayersIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import type * as maplibregl from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { BotaoIcone } from "@/components/botao-icone";
import { ehCelular } from "@/components/lugar";
import { temaAtual, useTema } from "@/components/tema";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { svgImagemDoIcone, tipoDoNegocio } from "@/lib/icones-negocio";
import { criarEstiloMapa, type TemaMapa } from "@/lib/mapa-estilos";
import type { Lugar } from "@/lib/rastro";
import { classificarSite, temSiteProprio } from "@/lib/site";
import { cn } from "@/lib/utils";

export type LugarBusca = Lugar & {
  /** Id estável (o da memória de Oportunidades), quando houver. */
  id?: string;
  jaTem: boolean;
  negocioId?: string;
  etapa?: string | null;
  contatadoEm?: string | null;
  etapaEm?: string | null;
};

export type StatusOverride = {
  negocioId?: string;
  etapa: string;
  contatadoEm?: string | null;
  etapaEm?: string | null;
};

export type StatusTerritorial = "virgem" | "esteira" | "abordado" | "respondeu" | "cliente" | "descartado";
/** A partir deste zoom os lugares viram ícones; abaixo, aparecem em grupos. */
const ZOOM_ICONES = 14;

export function idLugar(l: Lugar & { id?: string }): string {
  return l.id || l.placeId || l.linkMaps || `${l.nome}-${l.endereco ?? ""}`;
}

export const temCelular = ehCelular;

export function ehQuente(l: Lugar): boolean {
  return !temSiteProprio(l.site) && (l.nota ?? 0) >= 4.5 && temCelular(l.telefone);
}

export type PesoSite = "forte" | "medio" | "neutro";

/**
 * Chance de virar cliente (0 a 100). O peso do site depende do que você vende (Conta, O que você vende):
 * para quem vende site, não ter site é o sinal mais forte; para os outros, conta mais movimento e contato direto.
 */
export function scoreOportunidade(l: Lugar, pesoSite: PesoSite = "forte"): number {
  let pts = 0;
  const siteInfo = classificarSite(l.site);
  if (pesoSite === "forte") pts += siteInfo.tipo === "nenhum" ? 40 : siteInfo.tipo === "social" ? 34 : 8;
  else if (pesoSite === "medio") pts += siteInfo.tipo === "social" ? 30 : siteInfo.tipo === "nenhum" ? 22 : 16;
  else pts += 20;

  if (temCelular(l.telefone)) pts += 25;
  else if (l.telefone) pts += 8;

  if ((l.nota ?? 0) >= 4.5) pts += 20;
  else if ((l.nota ?? 0) >= 4.0) pts += 12;
  else if ((l.nota ?? 0) > 0) pts += 5;

  if ((l.totalAvaliacoes ?? 0) >= 50) pts += 15;
  else if ((l.totalAvaliacoes ?? 0) >= 15) pts += 9;
  else if ((l.totalAvaliacoes ?? 0) > 0) pts += 4;

  return Math.min(100, pts);
}

/** A mesma régua no mapa, na lista e nos filtros. */
export const boaChance = (l: Lugar, pesoSite: PesoSite = "forte") => ehQuente(l) || scoreOportunidade(l, pesoSite) >= 75;

export function resolverEtapa(l: LugarBusca, override?: StatusOverride, adicionadoId?: string): string | null {
  if (override?.etapa) return override.etapa;
  if (l.etapa) return l.etapa;
  if (l.jaTem || adicionadoId) return "ENCONTRADO";
  return null;
}

export function statusTerritorial(etapa: string | null): StatusTerritorial {
  if (etapa === "FECHADO" || etapa === "PRODUCAO" || etapa === "ENTREGUE") return "cliente";
  if (etapa === "RESPONDEU" || etapa === "BRIEFING" || etapa === "PREVIA_ENVIADA" || etapa === "NEGOCIANDO") return "respondeu";
  if (etapa === "CONTATADO") return "abordado";
  if (etapa === "ENCONTRADO" || etapa === "PREVIA_PRONTA") return "esteira";
  if (etapa === "DESCARTADO") return "descartado";
  return "virgem";
}

type Props = {
  lugares: LugarBusca[];
  selecionadoId: string | null;
  destacadoId: string | null;
  adicionados: Record<string, string>;
  statusOverrides?: Record<string, StatusOverride>;
  aoSelecionar: (id: string | null) => void;
  aoDestacar: (id: string | null) => void;
  /** Área varrida por cada busca (anéis). */
  areas?: AreaBusca[];
  /** Quanto "não ter site" pesa na chance (depende do que o dono vende). */
  pesoSite?: PesoSite;
  /** Alvo do "Buscar ao redor": o círculo que vai ser varrido. */
  mira?: { centro: [number, number]; raioKm: number } | null;
  /** Os filtros em uso: quando mudam, o mapa enquadra o que sobrou. */
  quadro: string;
};

/** O que a cor do aro diz. São as mesmas da legenda. */
const COR = { chance: "#15803d", esteira: "#3b6fd6", cliente: "#b45309", outro: "#64748b" } as const;
type Situacao = keyof typeof COR;
const LEGENDA: [Situacao, string][] = [
  ["chance", "Boa chance"],
  ["esteira", "Na esteira"],
  ["cliente", "Cliente"],
  ["outro", "Outros"],
];
const COR_MIRA = "#3b6fd6";

type Camadas = { novos: boolean; chamados: boolean; areas: boolean; predios: boolean };
const CAMADAS: [keyof Camadas, string][] = [
  ["novos", "Onde falta chamar gente"],
  ["chamados", "Onde já chamei"],
  ["areas", "Áreas já buscadas"],
  ["predios", "Prédios em 3D"],
];
const GUARDA = "garimpo:mapa";

/** Nome da imagem do ícone no mapa ("ic|ícone|cor"); a imagem é desenhada na hora em que o mapa pede. */
const imagemDoPonto = (l: Lugar, tema: TemaMapa) => `ic|${tipoDoNegocio(l.categoria, l.nome).icone}|${tema === "noturno" ? "#e2e8f0" : "#334155"}`;

const imagensProntas = new Map<string, Promise<HTMLImageElement>>();
function desenharImagem(nome: string) {
  if (!imagensProntas.has(nome)) {
    const [, icone, cor] = nome.split("|");
    const img = new Image(40, 40);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgImagemDoIcone(icone, cor, 40))}`;
    imagensProntas.set(nome, img.decode().then(() => img));
  }
  return imagensProntas.get(nome)!;
}

/** Garante no mapa todos os ícones que os pontos vão pedir (antes de desenhar, para não piscar). */
async function prepararImagens(map: maplibregl.Map, d: DadosMapa) {
  const nomes = new Set(d.pontos.features.map((f) => String(f.properties?.img)));
  await Promise.all(
    [...nomes].map(async (nome) => {
      const img = await desenharImagem(nome).catch(() => null);
      if (!img) return;
      if (map.hasImage(nome)) map.updateImage(nome, img);
      else map.addImage(nome, img, { pixelRatio: 2 });
    }),
  );
}

/** Pedido de ícone que ainda não chegou: responde já com um vazio (o mapa exige na hora) e troca pelo real quando ficar pronto. */
function imagemQueFalta(map: maplibregl.Map, nome: string) {
  if (!nome.startsWith("ic|") || map.hasImage(nome)) return;
  map.addImage(nome, { width: 1, height: 1, data: new Uint8Array(4) });
  void desenharImagem(nome).then((img) => map.hasImage(nome) && map.updateImage(nome, img)).catch(() => undefined);
}

/** Círculo (polígono de 64 lados) em volta de um centro, raio em metros. */
function circulo(centro: [number, number], raioM: number): GeoJSON.Polygon {
  const [lng, lat] = centro;
  const dLat = raioM / 111_320;
  const dLng = raioM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const anel: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    anel.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: "Polygon", coordinates: [anel] };
}

export type AreaBusca = { id: string; rotulo: string; centro: [number, number]; raioM: number };

const SRC_PONTOS = "garimpo-pontos";
const SRC_HEAT_OPORT = "garimpo-heat-oport";
const SRC_HEAT_ABORD = "garimpo-heat-abord";
const SRC_AREAS = "garimpo-areas";
const SRC_AREAS_ROT = "garimpo-areas-rot";
const SRC_MIRA = "garimpo-mira";
const LYR_HEAT_OPORT = "garimpo-heat-oport-lyr";
const LYR_HEAT_ABORD = "garimpo-heat-abord-lyr";
const LYR_AREA_FILL = "garimpo-area-fill";
const LYR_AREA_LINHA = "garimpo-area-linha";
const LYR_AREA_ROT = "garimpo-area-rot";
const LYR_MIRA_FILL = "garimpo-mira-fill";
const LYR_MIRA_LINHA = "garimpo-mira-linha";
const LYR_MIRA_CENTRO = "garimpo-mira-centro";
const LYR_GRUPO = "garimpo-grupo";
const LYR_GRUPO_NUM = "garimpo-grupo-num";
const LYR_PT = "garimpo-pt";
const LYR_PT_ICONE = "garimpo-pt-icone";
const LYR_PT_DEST = "garimpo-pt-dest";
const LYR_PT_SEL = "garimpo-pt-sel";

type DadosMapa = {
  pontos: GeoJSON.FeatureCollection;
  oportunidades: GeoJSON.FeatureCollection;
  abordados: GeoJSON.FeatureCollection;
  areas: GeoJSON.FeatureCollection;
  areasRotulo: GeoJSON.FeatureCollection;
  mira: GeoJSON.FeatureCollection;
};
type OpcoesMapa = { camadas: Camadas; tema: TemaMapa };

function fonte(map: maplibregl.Map, id: string, data: GeoJSON.FeatureCollection, extra: Record<string, unknown> = {}) {
  const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
  if (src) src.setData(data);
  else map.addSource(id, { type: "geojson", data, ...extra } as maplibregl.GeoJSONSourceSpecification);
}
function camada(map: maplibregl.Map, spec: maplibregl.LayerSpecification, visivel: boolean) {
  if (!map.getLayer(spec.id)) map.addLayer({ ...spec, layout: { ...(("layout" in spec && spec.layout) || {}), visibility: visivel ? "visible" : "none" } } as maplibregl.LayerSpecification);
  else map.setLayoutProperty(spec.id, "visibility", visivel ? "visible" : "none");
}

const solto: maplibregl.FilterSpecification = ["!", ["has", "point_count"]];
const soEste = (id: string | null): maplibregl.FilterSpecification => ["all", solto, ["==", ["get", "id"], id ?? ""]];

/** Aro do lugar escolhido e do que está sob o mouse. Separado dos dados: passar o mouse na lista não redesenha o mapa. */
function marcarEscolhidos(map: maplibregl.Map, selId: string | null, destId: string | null) {
  if (map.getLayer(LYR_PT_SEL)) map.setFilter(LYR_PT_SEL, soEste(selId));
  if (map.getLayer(LYR_PT_DEST)) map.setFilter(LYR_PT_DEST, soEste(destId));
}

/**
 * O território em camadas do próprio mapa (presas ao endereço em qualquer zoom): de longe, grupos com a
 * contagem (verdes quando boa parte vale chamar); de perto, cada lugar com o ícone do ramo e o aro da
 * situação. Calor e áreas das buscas só aparecem se ligados em Camadas.
 */
function aplicarCamadas(map: maplibregl.Map, d: DadosMapa, o: OpcoesMapa) {
  const escuro = o.tema === "noturno";
  const tinta = escuro ? "#eceef2" : "#14181f";
  const papel = escuro ? "#16191e" : "#ffffff";
  if (map.getLayer("building-3d")) map.setLayoutProperty("building-3d", "visibility", o.camadas.predios ? "visible" : "none");
  fonte(map, SRC_AREAS, d.areas);
  fonte(map, SRC_AREAS_ROT, d.areasRotulo);
  fonte(map, SRC_HEAT_OPORT, d.oportunidades);
  fonte(map, SRC_HEAT_ABORD, d.abordados);
  fonte(map, SRC_PONTOS, d.pontos, {
    cluster: true,
    clusterMaxZoom: ZOOM_ICONES - 1,
    clusterRadius: 46,
    clusterProperties: { boas: ["+", ["get", "boa"]] },
  });

  // Área de cada busca
  camada(map, { id: LYR_AREA_FILL, type: "fill", source: SRC_AREAS, paint: { "fill-color": COR.outro, "fill-opacity": 0.06 } }, o.camadas.areas);
  camada(map, { id: LYR_AREA_LINHA, type: "line", source: SRC_AREAS, paint: { "line-color": COR.outro, "line-width": 1.5, "line-opacity": 0.8, "line-dasharray": [3, 2] } }, o.camadas.areas);
  camada(
    map,
    {
      id: LYR_AREA_ROT,
      type: "symbol",
      source: SRC_AREAS_ROT,
      minzoom: 8,
      layout: { "text-field": ["get", "rotulo"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-anchor": "bottom", "text-offset": [0, -0.3] },
      paint: { "text-halo-width": 1.4 },
    },
    o.camadas.areas,
  );
  map.setPaintProperty(LYR_AREA_ROT, "text-color", tinta);
  map.setPaintProperty(LYR_AREA_ROT, "text-halo-color", papel);

  // Buscar ao redor: o raio que vai ser varrido
  fonte(map, SRC_MIRA, d.mira);
  const temMira = d.mira.features.length > 0;
  camada(map, { id: LYR_MIRA_FILL, type: "fill", source: SRC_MIRA, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": COR_MIRA, "fill-opacity": 0.08 } }, temMira);
  camada(map, { id: LYR_MIRA_LINHA, type: "line", source: SRC_MIRA, filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": COR_MIRA, "line-width": 2, "line-opacity": 0.9 } }, temMira);
  camada(
    map,
    { id: LYR_MIRA_CENTRO, type: "circle", source: SRC_MIRA, filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 5, "circle-color": COR_MIRA, "circle-stroke-width": 2, "circle-stroke-color": "#ffffff" } },
    temMira,
  );

  // Calor: só na média distância (de longe vira mancha gigante; de perto quem fala é o ícone)
  const opacidadeCalor: maplibregl.DataDrivenPropertyValueSpecification<number> = ["interpolate", ["linear"], ["zoom"], 5, 0.4, 9, 0.6, 13, 0.5, 15, 0];
  const raioCalor: maplibregl.DataDrivenPropertyValueSpecification<number> = ["interpolate", ["linear"], ["zoom"], 5, 26, 8, 44, 11, 52, 14, 60];
  const calor = (id: string, origem: string, cor: [string, string, string], visivel: boolean) =>
    camada(
      map,
      {
        id,
        type: "heatmap",
        source: origem,
        paint: {
          "heatmap-weight": ["coalesce", ["get", "peso"], 0.7],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 8, 0.9, 14, 1.4],
          "heatmap-radius": raioCalor,
          "heatmap-opacity": opacidadeCalor,
          "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,0,0,0)", 0.25, cor[0], 0.6, cor[1], 1, cor[2]],
        },
      },
      visivel,
    );
  calor(LYR_HEAT_OPORT, SRC_HEAT_OPORT, ["rgba(21,128,61,0.25)", "rgba(21,128,61,0.5)", "rgba(21,128,61,0.8)"], o.camadas.novos);
  calor(LYR_HEAT_ABORD, SRC_HEAT_ABORD, ["rgba(59,111,214,0.25)", "rgba(59,111,214,0.5)", "rgba(59,111,214,0.8)"], o.camadas.chamados);

  // Grupos: tamanho = quantos lugares; verde quando 3 em cada 10 ou mais são boa chance
  const ehGrupo: maplibregl.FilterSpecification = ["has", "point_count"];
  const corGrupo: maplibregl.DataDrivenPropertyValueSpecification<string> = ["case", [">=", ["/", ["get", "boas"], ["get", "point_count"]], 0.3], COR.chance, COR.outro];
  const raioGrupo: maplibregl.DataDrivenPropertyValueSpecification<number> = ["step", ["get", "point_count"], 15, 10, 18, 50, 23, 200, 29];
  camada(map, { id: LYR_GRUPO, type: "circle", source: SRC_PONTOS, filter: ehGrupo, paint: { "circle-color": corGrupo, "circle-radius": raioGrupo, "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } }, true);
  camada(
    map,
    {
      id: LYR_GRUPO_NUM,
      type: "symbol",
      source: SRC_PONTOS,
      filter: ehGrupo,
      layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true, "text-ignore-placement": true },
      paint: { "text-color": "#ffffff" },
    },
    true,
  );

  // Lugar a lugar (de perto)
  const apagado: maplibregl.DataDrivenPropertyValueSpecification<number> = ["case", ["==", ["get", "status"], "descartado"], 0.45, 1];
  camada(
    map,
    {
      id: LYR_PT,
      type: "circle",
      source: SRC_PONTOS,
      filter: solto,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 12, 16, 15],
        "circle-stroke-color": ["get", "anel"],
        "circle-stroke-width": 2.5,
        "circle-opacity": apagado,
        "circle-stroke-opacity": apagado,
      },
    },
    true,
  );
  map.setPaintProperty(LYR_PT, "circle-color", papel);
  camada(
    map,
    {
      id: LYR_PT_ICONE,
      type: "symbol",
      source: SRC_PONTOS,
      filter: solto,
      layout: { "icon-image": ["get", "img"], "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.8, 16, 1], "icon-allow-overlap": true, "icon-ignore-placement": true },
      paint: { "icon-opacity": apagado },
    },
    true,
  );
  camada(map, { id: LYR_PT_DEST, type: "circle", source: SRC_PONTOS, filter: soEste(null), paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 18, "circle-stroke-width": 2, "circle-stroke-opacity": 0.7 } }, true);
  camada(map, { id: LYR_PT_SEL, type: "circle", source: SRC_PONTOS, filter: soEste(null), paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 19, "circle-stroke-width": 3 } }, true);
  map.setPaintProperty(LYR_PT_DEST, "circle-stroke-color", tinta);
  map.setPaintProperty(LYR_PT_SEL, "circle-stroke-color", tinta);
}

type Pedido = { d: DadosMapa; o: OpcoesMapa; sel: string | null; dest: string | null };

/** Desenha o pedido mais recente (ele pode ter mudado enquanto os ícones carregavam). */
async function desenhar(map: maplibregl.Map, pedido: { current: Pedido | null }, valendo = () => true) {
  if (!pedido.current) return;
  await prepararImagens(map, pedido.current.d);
  const p = pedido.current;
  if (!p || !valendo()) return;
  aplicarCamadas(map, p.d, p.o);
  marcarEscolhidos(map, p.sel, p.dest);
}

/** O mapa ocupa a caixa em que for posto (ela precisa ter altura). */
export function MapaRastro({ lugares, selecionadoId, destacadoId, adicionados, statusOverrides = {}, aoSelecionar, aoDestacar, areas = [], mira = null, pesoSite = "forte", quadro }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mlRef = useRef<typeof maplibregl | null>(null);
  // Callbacks mais recentes para os eventos do mapa (registrados uma vez só).
  const aoSelecionarRef = useRef(aoSelecionar);
  const aoDestacarRef = useRef(aoDestacar);
  useEffect(() => {
    aoSelecionarRef.current = aoSelecionar;
    aoDestacarRef.current = aoDestacar;
  });
  const ultimoQuadro = useRef<string | null>(null);
  const temaAplicado = useRef<TemaMapa>("noturno");

  const [pronto, setPronto] = useState(false);
  const toque = useSyncExternalStore(
    () => () => {},
    () => window.matchMedia("(pointer: coarse)").matches,
    () => false,
  );
  // O mapa acompanha o tema do painel.
  const tema: TemaMapa = useTema() === "escuro" ? "noturno" : "claro";
  const fotoRef = useRef<HTMLImageElement | null>(null);
  const [erroMapa, setErroMapa] = useState<string | null>(null);
  const [camadas, setCamadas] = useState<Camadas>({ novos: false, chamados: false, areas: false, predios: false });
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(GUARDA) || "{}") as Partial<Camadas>;
      setCamadas((c) => ({ ...c, ...g }));
    } catch {
      /* sem memória: começa com tudo desligado */
    }
  }, []);
  const ligar = (id: keyof Camadas, sim: boolean) => {
    const nova = { ...camadas, [id]: sim };
    setCamadas(nova);
    try {
      localStorage.setItem(GUARDA, JSON.stringify(nova));
    } catch {
      /* navegação anônima: vale só para agora */
    }
  };

  const pontosMapa = useMemo(
    () =>
      lugares
        .filter((l) => typeof l.latitude === "number" && typeof l.longitude === "number")
        .map((lugar) => {
          const id = idLugar(lugar);
          const status = statusTerritorial(resolverEtapa(lugar, statusOverrides[id], adicionados[id]));
          const boa = status === "virgem" && boaChance(lugar, pesoSite);
          const situacao: Situacao = boa ? "chance" : status === "cliente" ? "cliente" : status === "virgem" || status === "descartado" ? "outro" : "esteira";
          return { lugar, id, status, boa, situacao, score: scoreOportunidade(lugar, pesoSite) };
        }),
    [lugares, statusOverrides, adicionados, pesoSite],
  );

  const dadosMapa = useMemo<DadosMapa>(() => {
    const ponto = (i: (typeof pontosMapa)[number]): [number, number] => [i.lugar.longitude!, i.lugar.latitude!];
    const colecao = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });
    return {
      pontos: colecao(
        pontosMapa.map((i) => ({
          type: "Feature",
          properties: { id: i.id, status: i.status, boa: i.boa ? 1 : 0, anel: COR[i.situacao], img: imagemDoPonto(i.lugar, tema) },
          geometry: { type: "Point", coordinates: ponto(i) },
        })),
      ),
      oportunidades: colecao(
        pontosMapa.filter((i) => i.status === "virgem").map((i) => ({ type: "Feature", properties: { peso: Math.max(0.3, i.score / 100) }, geometry: { type: "Point", coordinates: ponto(i) } })),
      ),
      abordados: colecao(
        pontosMapa
          .filter((i) => i.status !== "virgem" && i.status !== "descartado")
          .map((i) => ({ type: "Feature", properties: { peso: i.status === "cliente" ? 1 : 0.8 }, geometry: { type: "Point", coordinates: ponto(i) } })),
      ),
      areas: colecao(areas.map((a) => ({ type: "Feature", properties: { id: a.id }, geometry: circulo(a.centro, a.raioM) }))),
      // Rótulo no topo do anel
      areasRotulo: colecao(areas.map((a) => ({ type: "Feature", properties: { rotulo: a.rotulo }, geometry: { type: "Point", coordinates: [a.centro[0], a.centro[1] + a.raioM / 111_320] } }))),
      mira: colecao(
        mira
          ? [
              { type: "Feature", properties: {}, geometry: circulo(mira.centro, mira.raioKm * 1000) },
              { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: mira.centro } },
            ]
          : [],
      ),
    };
  }, [pontosMapa, areas, mira, tema]);

  // Inicializa MapLibre GL
  useEffect(() => {
    let cancelado = false;
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    (async () => {
      const mod = await import("maplibre-gl");
      if (cancelado || !containerRef.current) return;
      const ML = mod;
      ML.setWorkerUrl("/maplibre-worker.mjs");
      mlRef.current = ML;

      const inicial: TemaMapa = temaAtual() === "escuro" ? "noturno" : "claro";
      temaAplicado.current = inicial;
      const map = new ML.Map({
        container: containerRef.current,
        style: criarEstiloMapa(inicial),
        center: [-47.0608, -22.9056],
        zoom: 4.2,
        pitch: 0,
        attributionControl: { compact: true },
        locale: { "Map.Title": "Mapa dos lugares", "AttributionControl.ToggleAttribution": "Mostrar os créditos do mapa" },
      });

      map.on("load", () => {
        if (cancelado) return;
        setErroMapa(null);
        setPronto(true);
        map.resize();
      });
      map.on("error", (e) => console.warn("[mapa]", e?.error?.message ?? e));
      // Se o mapa não carregar em 12 s (rede, WebGL desligado), avisa em vez de ficar vazio.
      setTimeout(() => {
        if (!cancelado && !map.loaded()) setErroMapa("O mapa não carregou. Confira a internet e recarregue a página.");
      }, 12_000);
      // Ícones dos tipos de negócio: desenhados na primeira vez que o mapa pede (e de novo depois de trocar o tema).
      map.on("styleimagemissing", (e) => imagemQueFalta(map, e.id));
      // Grupo: aproxima até ele se abrir.
      map.on("click", LYR_GRUPO, async (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const src = map.getSource(SRC_PONTOS) as maplibregl.GeoJSONSource;
        const z = await src.getClusterExpansionZoom(f.properties.cluster_id as number);
        map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.max(z, map.getZoom() + 1), duration: 400 });
      });
      map.on("click", LYR_PT, (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) aoSelecionarRef.current(id);
      });
      map.on("click", (e) => {
        const alvo = map.queryRenderedFeatures(e.point, { layers: [LYR_GRUPO, LYR_PT].filter((l) => map.getLayer(l)) });
        if (!alvo.length) aoSelecionarRef.current(null);
      });
      for (const l of [LYR_GRUPO, LYR_PT]) {
        map.on("mouseenter", l, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""));
      }
      map.on("mousemove", LYR_PT, (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) aoDestacarRef.current(id);
      });
      map.on("mouseleave", LYR_PT, () => aoDestacarRef.current(null));

      mapRef.current = map;
      // Só em desenvolvimento: deixa os testes automáticos lerem o estado do mapa.
      if (process.env.NODE_ENV !== "production") (window as unknown as { __mapaGarimpo?: unknown }).__mapaGarimpo = map;
    })();

    return () => {
      cancelado = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        setPronto(false);
      }
    };
  }, []);

  // Camadas: tudo passa por aqui. Guarda o pedido mais recente; se o estilo ainda carrega, aplica quando ficar pronto.
  const pedidoRef = useRef<Pedido | null>(null);
  useEffect(() => {
    pedidoRef.current = { d: dadosMapa, o: { camadas, tema }, sel: selecionadoId, dest: destacadoId };
  });
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map) return;
    let cancelado = false;
    const aplicar = () => void desenhar(map, pedidoRef, () => !cancelado);
    if (map.isStyleLoaded()) aplicar();
    else map.once("idle", aplicar);
    return () => {
      cancelado = true;
    };
  }, [pronto, dadosMapa, camadas]);

  useEffect(() => {
    const map = mapRef.current;
    if (pronto && map) marcarEscolhidos(map, selecionadoId, destacadoId);
  }, [pronto, selecionadoId, destacadoId]);

  // Tema: troca o estilo e refaz as camadas quando ele carregar
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map || temaAplicado.current === tema) return;
    temaAplicado.current = tema;
    // Troca suave: foto do mapa atual por cima, estilo novo por baixo, a foto some quando o novo terminar de desenhar.
    const foto = fotoRef.current;
    const trocar = () => {
      map.once("style.load", async () => {
        await desenhar(map, pedidoRef);
        map.once("idle", () => {
          if (!foto) return;
          foto.style.transition = "opacity 180ms ease";
          foto.style.opacity = "0";
          setTimeout(() => (foto.style.display = "none"), 200);
        });
      });
      // diff: false = estilo trocado por inteiro, com "style.load" no fim (no modo diff as camadas sumiam sem aviso).
      map.setStyle(criarEstiloMapa(tema), { diff: false });
    };
    map.once("render", () => {
      // Dentro do "render" o quadro ainda está no canvas: dá para fotografar.
      try {
        if (foto) {
          foto.src = map.getCanvas().toDataURL("image/jpeg", 0.9);
          foto.style.transition = "none";
          foto.style.opacity = "1";
          foto.style.display = "block";
        }
      } catch {
        /* sem foto: troca direto */
      }
      requestAnimationFrame(trocar);
    });
    map.triggerRepaint();
  }, [pronto, tema]);

  // Prédios em 3D: inclina o mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map) return;
    map.easeTo({ pitch: camadas.predios ? 52 : 0, bearing: camadas.predios ? -18 : 0, duration: 400 });
  }, [pronto, camadas.predios]);

  const enquadrar = (duracao: number) => {
    const map = mapRef.current;
    const ML = mlRef.current;
    if (!map || !ML || !pontosMapa.length) return;
    const bounds = new ML.LngLatBounds();
    for (const m of pontosMapa) bounds.extend([m.lugar.longitude!, m.lugar.latitude!]);
    // Folga maior em cima e à direita: é onde ficam os botões.
    map.fitBounds(bounds, { padding: { top: 72, right: 68, bottom: 64, left: 44 }, maxZoom: 15, duration: duracao });
  };

  // Enquadra os pontos quando os filtros mudam (mudar a etapa de um lugar não mexe a câmera)
  useEffect(() => {
    if (!pronto || !pontosMapa.length || ultimoQuadro.current === quadro) return;
    const primeira = ultimoQuadro.current === null;
    // Com o raio aberto, quem manda no enquadro é ele; com um lugar já escolhido pelo endereço da página, é o lugar.
    if (primeira || mira) {
      ultimoQuadro.current = quadro;
      if (!mira && !selecionadoId) enquadrar(0);
      return;
    }
    // Digitando na busca, espera a pausa entre as letras.
    const t = setTimeout(() => {
      ultimoQuadro.current = quadro;
      enquadrar(500);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, pontosMapa, quadro]);

  // Buscar ao redor: enquadra o raio inteiro
  const chaveMira = mira ? `${mira.centro.join(",")}|${mira.raioKm}` : "";
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map || !mira) return;
    const dLat = mira.raioKm / 111.32;
    const dLng = mira.raioKm / (111.32 * Math.cos((mira.centro[1] * Math.PI) / 180));
    map.fitBounds(
      [
        [mira.centro[0] - dLng, mira.centro[1] - dLat],
        [mira.centro[0] + dLng, mira.centro[1] + dLat],
      ],
      { padding: 32, duration: 500 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, chaveMira]);

  // Vai até o escolhido. Só quando muda o escolhido: atualizar a situação não pode mover a câmera de novo.
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map || !selecionadoId || mira) return;
    const item = pontosMapa.find((m) => m.id === selecionadoId);
    if (!item) return;
    map.easeTo({ center: [item.lugar.longitude!, item.lugar.latitude!], zoom: Math.min(Math.max(map.getZoom(), 15), 16.5), duration: 500 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, selecionadoId]);

  const darZoom = (delta: number) => {
    const map = mapRef.current;
    if (map) map.zoomTo(Math.max(2, Math.min(18, map.getZoom() + delta)), { duration: 200 });
  };

  const legenda = LEGENDA.map(([id, nome]) => (
    <li key={id} className="flex items-center gap-1.5">
      <span className="size-2.5 rounded-full" style={{ background: COR[id] }} aria-hidden /> {nome}
    </li>
  ));
  // Por cima do mapa o fundo tem que ser inteiro: o dos botões deixa passar o que está atrás no tema escuro.
  const placa = "rounded-md bg-card shadow-sm";

  return (
    <div className="absolute inset-0 overflow-hidden bg-muted">
      {/* O mapa guarda as camadas dele para si: o que vem depois fica por cima. */}
      <div ref={containerRef} style={{ position: "absolute", inset: 0, isolation: "isolate" }} />
      {/* Foto do mapa durante a troca de tema (ver efeito do tema) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={fotoRef} alt="" aria-hidden className="pointer-events-none absolute inset-0 size-full" style={{ display: "none", objectFit: "fill" }} />
      {!pronto && (
        <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center text-muted-foreground">
          {erroMapa ?? "Carregando o mapa"}
        </p>
      )}
      {pronto && !pontosMapa.length && (
        <p className="pointer-events-none absolute inset-x-0 top-16 px-4 text-center">
          <span className={cn("inline-block border px-3 py-1.5", placa)}>{lugares.length ? "Estes lugares vieram sem posição no mapa" : "Nenhum lugar com esses filtros"}</span>
        </p>
      )}

      <div className="absolute top-3 right-3 flex flex-col items-end gap-2">
        <div className={placa}>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <LayersIcon data-icon="inline-start" />
              Camadas
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Mostrar no mapa</DropdownMenuLabel>
                {CAMADAS.map(([id, nome]) => (
                  <DropdownMenuCheckboxItem key={id} checked={camadas[id]} onCheckedChange={(sim) => ligar(id, sim)}>
                    {nome}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
              <div className="sm:hidden">
                <DropdownMenuSeparator />
                <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-2 py-1.5 text-sm text-muted-foreground" aria-label="Cores do mapa">
                  {legenda}
                </ul>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <ButtonGroup orientation="vertical" aria-label="Aproximar e afastar" className={placa}>
          <BotaoIcone nome="Ver todos os lugares" variant="outline" size="icon-sm" onClick={() => enquadrar(400)}>
            <MaximizeIcon />
          </BotaoIcone>
          {/* No toque, quem aproxima são os dedos */}
          {!toque && (
            <>
              <BotaoIcone nome="Aproximar" variant="outline" size="icon-sm" onClick={() => darZoom(1)}>
                <PlusIcon />
              </BotaoIcone>
              <BotaoIcone nome="Afastar" variant="outline" size="icon-sm" onClick={() => darZoom(-1)}>
                <MinusIcon />
              </BotaoIcone>
            </>
          )}
        </ButtonGroup>
      </div>

      <ul className={cn("pointer-events-none absolute bottom-3 left-3 hidden items-center gap-3 border px-3 py-1.5 text-xs sm:flex", placa)} aria-label="Cores do mapa">
        {legenda}
      </ul>
    </div>
  );
}
