"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Conta } from "@/components/blocos";
import { Opcoes } from "@/components/escolhas";

export type Clique = { x: number; y: number; largura: number | null };

const VISTAS = {
  computador: { nome: "Computador", largura: 1280, tela: 900, cabe: (l: number | null) => (l ?? 1280) >= 640 },
  celular: { nome: "Celular", largura: 390, tela: 844, cabe: (l: number | null) => (l ?? 1280) < 640 },
} as const;
type Vista = keyof typeof VISTAS;

/** Cores do calor: de poucos cliques (âmbar) a muitos (vermelho). */
const CORES = ["#f5b83d", "#f08a24", "#dc3c22", "#a01818"];

function paleta() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 1;
  const g = c.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 256, 0);
  CORES.forEach((c, i) => gr.addColorStop(i / (CORES.length - 1), c));
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 1);
  return g.getImageData(0, 0, 256, 1).data;
}

function desenhar(canvas: HTMLCanvasElement, pontos: { x: number; y: number }[], raio: number) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!pontos.length) return;
  // Quanto mais clique no mesmo lugar, mais forte: cada um soma um pouco de opacidade.
  const forca = Math.min(0.5, Math.max(0.12, 3 / Math.sqrt(pontos.length + 4)));
  for (const p of pontos) {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, raio);
    g.addColorStop(0, `rgba(0,0,0,${forca})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(p.x - raio, p.y - raio, raio * 2, raio * 2);
  }
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const cor = paleta();
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    const a = d[i];
    if (!a) continue;
    const k = a * 4;
    d[i - 3] = cor[k];
    d[i - 2] = cor[k + 1];
    d[i - 1] = cor[k + 2];
    d[i] = Math.min(235, 60 + a * 1.6);
  }
  ctx.putImageData(img, 0, 0);
}

/** A prévia de verdade, com o calor dos cliques por cima. */
export function MapaCalor({ html, cliques }: { html: string; cliques: Clique[] }) {
  const porVista = useMemo(() => ({ computador: cliques.filter((c) => VISTAS.computador.cabe(c.largura)).length, celular: cliques.filter((c) => VISTAS.celular.cabe(c.largura)).length }), [cliques]);
  const [vista, setVista] = useState<Vista>(porVista.celular > porVista.computador ? "celular" : "computador");
  const [altura, setAltura] = useState(900);
  const [caixaW, setCaixaW] = useState(800);
  const caixa = useRef<HTMLDivElement>(null);
  const quadro = useRef<HTMLIFrameElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const v = VISTAS[vista];

  // A prévia roda isolada (sem acesso ao painel); só avisa a altura dela. O quadro tem a altura da página inteira,
  // então uma seção de 100vh cresceria junto com ele sem parar: aqui vh vira a altura de uma tela de verdade.
  const doc = useMemo(
    () =>
      html.replace(/(\d*\.?\d+)[sld]?vh\b/g, (_, n: string) => `${(Number(n) * v.tela) / 100}px`) +
      `<style>.h-screen{height:${v.tela}px!important}.min-h-screen{min-height:${v.tela}px!important}</style>` +
      `<script>(function(){function m(){parent.postMessage({garimpoAltura:Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0)},"*")}addEventListener("load",m);setTimeout(m,600);setTimeout(m,2000);try{new ResizeObserver(m).observe(document.documentElement)}catch(e){}})();</script>`,
    [html, v.tela],
  );

  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (e.source !== quadro.current?.contentWindow) return;
      const h = Number((e.data as { garimpoAltura?: number })?.garimpoAltura);
      if (h > 100) setAltura(Math.min(h, 30000));
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, []);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCaixaW(el.clientWidth));
    ro.observe(el);
    setCaixaW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = tela.current;
    if (!c) return;
    c.width = v.largura;
    c.height = altura;
    const pontos = cliques.filter((p) => v.cabe(p.largura)).map((p) => ({ x: (p.x / 100) * v.largura, y: p.y }));
    desenhar(c, pontos, vista === "celular" ? 26 : 34);
  }, [cliques, altura, v, vista]);

  const escala = Math.min(1, caixaW / v.largura);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Opcoes
          aria-label="Tamanho da tela"
          valor={vista}
          aoMudar={setVista}
          opcoes={(Object.keys(VISTAS) as Vista[]).map((k) => ({
            valor: k,
            rotulo: (
              <>
                {VISTAS[k].nome} <Conta>{porVista[k]}</Conta>
              </>
            ),
          }))}
        />
        <span className="flex items-center gap-2 text-muted-foreground">
          Poucos cliques
          <span className="flex overflow-hidden rounded-sm" aria-hidden>
            {CORES.map((c) => (
              <span key={c} className="h-2.5 w-4" style={{ background: c }} />
            ))}
          </span>
          Muitos
        </span>
      </div>
      <div ref={caixa} tabIndex={0} role="region" aria-label="Mapa dos cliques na página" className="relative max-h-[70dvh] overflow-x-hidden overflow-y-auto rounded-lg border bg-muted outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
        <div className="relative mx-auto" style={{ width: v.largura * escala, height: altura * escala }}>
          <div inert className="absolute left-0 top-0 origin-top-left" style={{ width: v.largura, height: altura, transform: `scale(${escala})` }}>
            <iframe ref={quadro} title="Prévia" srcDoc={doc} sandbox="allow-scripts" className="pointer-events-none block border-0 bg-white" style={{ width: v.largura, height: altura }} />
            <canvas ref={tela} className="pointer-events-none absolute inset-0" style={{ width: v.largura, height: altura }} aria-hidden />
          </div>
        </div>
      </div>
    </div>
  );
}
