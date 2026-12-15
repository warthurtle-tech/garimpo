import type { StyleSpecification } from "maplibre-gl";

const SOURCE_URL = "https://tiles.openfreemap.org/planet";
const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

export type TemaMapa = "noturno" | "claro";

export function criarEstiloMapa(tema: TemaMapa): StyleSpecification {
  if (tema === "claro") return estiloClean();
  return estiloNoturno();
}

/** Noturno do Garimpo: fundo grafite e ruas em cinza, para o que salta aos olhos serem os lugares. */
function estiloNoturno(): StyleSpecification {
  return {
    version: 8,
    name: "Garimpo Noturno",
    glyphs: GLYPHS_URL,
    sources: {
      openmaptiles: {
        type: "vector",
        url: SOURCE_URL,
      },
    },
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
      {
        id: "building-2d",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 13,
        paint: {
          "fill-color": "#1a1e24",
          "fill-outline-color": "#262c35",
        },
      },
      {
        id: "building-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14,
        paint: {
          "fill-extrusion-color": "#232932",
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 10],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.85,
        },
      },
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
      {
        id: "boundary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        filter: ["<=", "admin_level", 4],
        paint: {
          "line-color": "#3a424d",
          "line-width": 1,
          "line-dasharray": [3, 2],
        },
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
        paint: {
          "text-color": "#939dab",
          "text-halo-color": "#12151a",
          "text-halo-width": 1.6,
        },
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
        paint: {
          "text-color": "#b7c0cc",
          "text-halo-color": "#12151a",
          "text-halo-width": 2,
        },
      },
    ],
  };
}

/** Claro: fundo cinza-papel e ruas brancas, para o que salta aos olhos serem os lugares. */
function estiloClean(): StyleSpecification {
  return {
    version: 8,
    name: "Garimpo Clean",
    glyphs: GLYPHS_URL,
    sources: {
      openmaptiles: {
        type: "vector",
        url: SOURCE_URL,
      },
    },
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
      {
        id: "building-2d",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 13,
        paint: { "fill-color": "#e2e6ec", "fill-outline-color": "#d6dce5" },
      },
      {
        id: "building-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14,
        paint: {
          "fill-extrusion-color": "#dce1e8",
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 10],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.85,
        },
      },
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
      {
        id: "boundary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        filter: ["<=", "admin_level", 4],
        paint: { "line-color": "#c7ced9", "line-width": 1, "line-dasharray": [3, 2] },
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
        paint: { "text-color": "#5b6472", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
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
        paint: { "text-color": "#374151", "text-halo-color": "#ffffff", "text-halo-width": 1.8 },
      },
    ],
  };
}
