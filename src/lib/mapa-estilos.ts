import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

const SOURCE_URL = "https://tiles.openfreemap.org/planet";
const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

const BASE = { version: 8, glyphs: GLYPHS_URL, sources: { openmaptiles: { type: "vector", url: SOURCE_URL } } } satisfies Partial<StyleSpecification>;

export type TemaMapa = "noturno" | "claro";

export function criarEstiloMapa(tema: TemaMapa): StyleSpecification {
  if (tema === "claro") return estiloClean();
  return estiloNoturno();
}

const predios = (cor: { chao: string; contorno: string; torre: string }): LayerSpecification[] => [
  {
    id: "building-2d",
    type: "fill",
    source: "openmaptiles",
    "source-layer": "building",
    minzoom: 13,
    paint: { "fill-color": cor.chao, "fill-outline-color": cor.contorno },
  },
  {
    id: "building-3d",
    type: "fill-extrusion",
    source: "openmaptiles",
    "source-layer": "building",
    minzoom: 14,
    paint: {
      "fill-extrusion-color": cor.torre,
      "fill-extrusion-height": ["coalesce", ["get", "render_height"], 10],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      "fill-extrusion-opacity": 0.85,
    },
  },
];

const divisasENomes = (cor: { divisa: string; rua: string; lugar: string; halo: string; haloLugar: number }): LayerSpecification[] => [
  {
    id: "boundary",
    type: "line",
    source: "openmaptiles",
    "source-layer": "boundary",
    filter: ["<=", "admin_level", 4],
    paint: { "line-color": cor.divisa, "line-width": 1, "line-dasharray": [3, 2] },
  },
  {
    id: "road-label",
    type: "symbol",
    source: "openmaptiles",
    "source-layer": "transportation_name",
    minzoom: 13,
    layout: {
      "symbol-placement": "line",
      "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": 11,
    },
    paint: { "text-color": cor.rua, "text-halo-color": cor.halo, "text-halo-width": 1.6 },
  },
  {
    id: "place-label",
    type: "symbol",
    source: "openmaptiles",
    "source-layer": "place",
    filter: ["in", "class", "city", "town", "suburb", "neighbourhood", "state"],
    layout: {
      "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["match", ["get", "class"], "city", 14, "state", 13, "town", 12, 11],
    },
    paint: { "text-color": cor.lugar, "text-halo-color": cor.halo, "text-halo-width": cor.haloLugar },
  },
];

/** Noturno do Garimpo: fundo grafite e ruas em cinza, para o que salta aos olhos serem os lugares. */
function estiloNoturno(): StyleSpecification {
  return {
    ...BASE,
    name: "Garimpo Noturno",
    layers: [
      {
        id: "bg",
        type: "background",
        paint: { "background-color": "#12151a" },
      },
      {
        id: "landuse",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landuse",
        paint: { "fill-color": "#15191f", "fill-opacity": 0.85 },
      },
      {
        id: "park",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        paint: { "fill-color": "#171d1f" },
      },
      {
        id: "landcover-wood",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["in", "class", "wood", "grass"],
        paint: { "fill-color": "#161b1d", "fill-opacity": 0.7 },
      },
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: { "fill-color": "#1c2733" },
      },
      {
        id: "waterway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        paint: {
          "line-color": "#233140",
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 15, 3],
        },
      },
      {
        id: "aeroway",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "aeroway",
        paint: { "fill-color": "#1a1e24" },
      },
      ...predios({ chao: "#1a1e24", contorno: "#262c35", torre: "#232932" }),
      {
        id: "road-service",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 13,
        filter: ["in", "class", "service", "track", "path"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#262c35",
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.6, 17, 2.2],
        },
      },
      {
        id: "road-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 11,
        filter: ["==", "class", "minor"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#2d343e",
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.7, 14, 2.2, 17, 5.5],
        },
      },
      {
        id: "road-secondary-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["in", "class", "tertiary", "secondary"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#12151a",
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.8, 14, 5.5, 17, 11],
        },
      },
      {
        id: "road-secondary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["in", "class", "tertiary", "secondary"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#3a434f",
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1, 14, 3.6, 17, 8],
        },
      },
      {
        id: "road-primary-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#12151a",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.4, 10, 4.2, 14, 8, 17, 14],
        },
      },
      {
        id: "road-primary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#4d5766",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.8, 10, 2.4, 14, 5.2, 17, 10],
        },
      },
      ...divisasENomes({ divisa: "#3a424d", rua: "#939dab", lugar: "#b7c0cc", halo: "#12151a", haloLugar: 2 }),
    ],
  };
}

/** Claro: fundo cinza-papel e ruas brancas, para o que salta aos olhos serem os lugares. */
function estiloClean(): StyleSpecification {
  return {
    ...BASE,
    name: "Garimpo Clean",
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#eff1f5" } },
      { id: "park", type: "fill", source: "openmaptiles", "source-layer": "park", paint: { "fill-color": "#e2ece2" } },
      {
        id: "landcover",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["in", "class", "wood", "grass"],
        paint: { "fill-color": "#e6eee5", "fill-opacity": 0.7 },
      },
      { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water", paint: { "fill-color": "#cfe0f2" } },
      {
        id: "waterway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        paint: { "line-color": "#c6daf0", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 15, 3] },
      },
      ...predios({ chao: "#e2e6ec", contorno: "#d6dce5", torre: "#dce1e8" }),
      {
        id: "road-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 11,
        filter: ["in", "class", "minor", "service"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.8, 14, 2.8, 17, 6.5] },
      },
      {
        id: "road-secondary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["in", "class", "tertiary", "secondary"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.2, 14, 4.2, 17, 9] },
      },
      {
        id: "road-primary-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#cdd4de", "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.4, 10, 4.4, 14, 7.8, 17, 13] },
      },
      {
        id: "road-primary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.9, 10, 2.8, 14, 5.6, 17, 10] },
      },
      ...divisasENomes({ divisa: "#c7ced9", rua: "#5b6472", lugar: "#374151", halo: "#ffffff", haloLugar: 1.8 }),
    ],
  };
}
