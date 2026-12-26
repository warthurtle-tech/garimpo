import "server-only";

import { randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import path from "node:path";

import sharp from "sharp";

import { listaDeLinks, lerFotos, resumirHorario, usuarioInstagram, type Foto, type OrigemFoto } from "@/lib/briefing";
import { integracao } from "@/lib/config";
import { db } from "@/lib/db";
import { InstagramErro, instagramLigado, perfilInstagram } from "@/lib/instagram";
import { DADOS } from "@/lib/midia";
import { mesmoLugar, nomeNormalizado } from "@/lib/rastro";
import { garantirBriefing } from "@/lib/sites/briefings";

/**
 * Logo e fotos de cada lead, em dados/sites/{negocioId}/. Vêm do Google (Places),
 * do Instagram (API oficial), dos links do briefing ou enviadas no painel.
 * Tudo vira WebP sem metadados, até 1600 px.
 */

const PASTA = path.join(DADOS, "sites");
const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_FOTOS = 24;

const idValido = (id: string) => /^[a-z0-9]{10,40}$/i.test(id);
export const fotoValida = (n: string) => /^[a-f0-9]{16}\.webp$/.test(n);

export async function lerFoto(negocioId: string, arquivo: string): Promise<Buffer | null> {
  if (!idValido(negocioId) || !fotoValida(arquivo)) return null;
  return readFile(path.join(PASTA, negocioId, arquivo)).catch(() => null);
}

export async function apagarFotosDo(negocioId: string) {
  if (idValido(negocioId)) await rm(path.join(PASTA, negocioId), { recursive: true, force: true }).catch(() => null);
}

/** Grava a imagem (qualquer formato comum) como WebP. Erro se não for imagem. */
export async function guardarFoto(negocioId: string, dados: Buffer, f: { tipo: Foto["tipo"]; origem: OrigemFoto; credito?: string | null; fonte?: string | null }): Promise<Foto> {
  if (!idValido(negocioId)) throw new Error("Negócio inválido.");
  const entrada = sharp(dados, { limitInputPixels: 60_000_000 });
  const formato = (await entrada.metadata().catch(() => null))?.format;
  if (!formato || !["jpeg", "png", "webp", "gif", "avif", "heif", "tiff"].includes(formato)) throw new Error("Isso não é uma imagem que eu saiba abrir (use JPG, PNG ou WebP).");
  const lado = f.tipo === "logo" ? 640 : 1600;
  const { data, info } = await entrada.rotate().resize({ width: lado, height: lado, fit: "inside", withoutEnlargement: true }).webp({ quality: f.tipo === "logo" ? 90 : 80 }).toBuffer({ resolveWithObject: true });
  const arquivo = `${randomBytes(8).toString("hex")}.webp`;
  await mkdir(path.join(PASTA, negocioId), { recursive: true });
  await writeFile(path.join(PASTA, negocioId, arquivo), data);
  return { arquivo, tipo: f.tipo, origem: f.origem, credito: f.credito ?? null, fonte: f.fonte ?? null, largura: info.width, altura: info.height };
}

/** Versão menor, em JPEG, para a IA olhar (gasta menos). */
export async function fotoParaIa(negocioId: string, arquivo: string): Promise<{ mime: string; base64: string } | null> {
  const b = await lerFoto(negocioId, arquivo);
  if (!b) return null;
  const j = await sharp(b).flatten({ background: "#ffffff" }).resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
  return { mime: "image/jpeg", base64: j.toString("base64") };
}

// ------------------------------------------------------------------ cores

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;

/** As cores que mais aparecem, com as vivas na frente do cinza, do branco e do preto. */
export async function paletaDe(imagens: Buffer[]): Promise<string[]> {
  const caixas = new Map<string, { r: number; g: number; b: number; n: number }>();
  for (const img of imagens) {
    const { data } = await sharp(img).ensureAlpha().resize(64, 64, { fit: "cover" }).raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const k = `${r >> 5},${g >> 5},${b >> 5}`;
      const c = caixas.get(k) ?? { r: 0, g: 0, b: 0, n: 0 };
      c.r += r;
      c.g += g;
      c.b += b;
      c.n++;
      caixas.set(k, c);
    }
  }
  // Menos de 2,5% é borda suavizada ou sujeira de compressão, não cor da marca.
  const total = [...caixas.values()].reduce((s, c) => s + c.n, 0);
  const cores = [...caixas.values()].filter((c) => c.n >= total * 0.025).map((c) => {
    const [r, g, b] = [c.r / c.n, c.g / c.n, c.b / c.n];
    const max = Math.max(r, g, b);
    const saturacao = max ? (max - Math.min(r, g, b)) / max : 0;
    return { r, g, b, peso: c.n * (0.25 + saturacao * (max / 255) * 2) };
  });
  const escolhidas: typeof cores = [];
  for (const c of cores.sort((a, b) => b.peso - a.peso)) {
    if (escolhidas.every((e) => Math.hypot(e.r - c.r, e.g - c.g, e.b - c.b) > 60)) escolhidas.push(c);
    if (escolhidas.length === 5) break;
  }
  return escolhidas.map((c) => hex(c.r, c.g, c.b));
}

// ------------------------------------------------------------------ baixar de fora

function ipPrivado(ip: string) {
  if (ip.includes(":")) return /^(::1?$|f[cd]|fe[89ab]|::ffff:)/i.test(ip);
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

/** Baixa uma imagem da internet (nunca da rede interna), com limite de tamanho. */
async function baixar(endereco: string): Promise<Buffer> {
  let url = new URL(endereco);
  for (let salto = 0; salto < 4; salto++) {
    if (!/^https?:$/.test(url.protocol)) throw new Error("link inválido");
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((x) => x.address);
    if (!ips.length) throw new Error("endereço não encontrado");
    if (ips.some(ipPrivado)) throw new Error("endereço não permitido");
    const r = await fetch(url, { redirect: "manual", headers: { accept: "image/*" }, signal: AbortSignal.timeout(20_000), cache: "no-store" });
    const para = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (para) {
      url = new URL(para, url);
      continue;
    }
    if (!r.ok) throw new Error(`o site respondeu ${r.status}`);
    if (/text\/html/i.test(r.headers.get("content-type") ?? "")) throw new Error("o link abre uma página, não a imagem");
    if (Number(r.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("imagem grande demais");
    const partes: Uint8Array[] = [];
    let total = 0;
    for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) {
      total += p.length;
      if (total > MAX_BYTES) throw new Error("imagem grande demais");
      partes.push(p);
    }
    return Buffer.concat(partes);
  }
  throw new Error("redirecionamentos demais");
}

const motivo = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ------------------------------------------------------------------ Google

type Detalhes = {
  id?: string;
  displayName?: { text?: string };
  nationalPhoneNumber?: string;
  location?: { latitude?: number; longitude?: number };
  photos?: { name?: string; authorAttributions?: { displayName?: string }[] }[];
  regularOpeningHours?: { weekdayDescriptions?: string[] };
};
type Lead = { id: string; nome: string; cidade: string | null; telefone: string | null; whatsapp: string | null; placeId: string | null };

/** Fotos do perfil do negócio no Google, com as do dono na frente, e o horário. `falhou`: ele tem fotos, mas nenhuma baixou. */
async function doGoogle(n: Lead, quantas: number): Promise<{ fotos: Foto[]; falhou: boolean; horario: string | null }> {
  const chave = String((await integracao("rastro", "google_places"))?.apiKey ?? "").trim();
  if (!chave) throw new Error("ligue o Google Places em Conexões → Rastro");
  const base = "https://places.googleapis.com/v1";
  const campos = ["id", "displayName", "nationalPhoneNumber", "photos", "regularOpeningHours.weekdayDescriptions"];
  const pedir = async <T,>(url: string, init: RequestInit = {}) => {
    const r = await fetch(url, { ...init, headers: { "x-goog-api-key": chave, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(25_000), cache: "no-store" });
    const d = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
    if (!r.ok) throw new Error((d.error?.message ?? `Google respondeu ${r.status}`).slice(0, 160));
    return d;
  };
  let lugar: Detalhes | null = null;
  if (n.placeId && /^ChI[\w-]{10,}$/.test(n.placeId)) {
    lugar = await pedir<Detalhes>(`${base}/places/${n.placeId}?languageCode=pt-BR`, { headers: { "x-goog-fieldmask": campos.join(",") } });
  } else {
    // Cadastrado à mão (ou achado em outra fonte): procura pelo nome e só aceita se for o mesmo negócio.
    const d = await pedir<{ places?: Detalhes[] }>(`${base}/places:searchText`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-fieldmask": campos.map((c) => `places.${c}`).join(",") },
      body: JSON.stringify({ textQuery: [n.nome, n.cidade].filter(Boolean).join(" "), languageCode: "pt-BR", regionCode: "BR", pageSize: 3 }),
    });
    const lugarDe = (nome: string, telefone: string | null) => ({ placeId: null, nome, endereco: null, nota: null, totalAvaliacoes: null, site: null, telefone, linkMaps: null, categoria: null, latitude: null, longitude: null });
    lugar = d.places?.find((p) => [n.telefone, n.whatsapp].some((t) => mesmoLugar(lugarDe(n.nome, t), lugarDe(p.displayName?.text ?? "", p.nationalPhoneNumber ?? null)))) ?? null;
    if (!lugar) throw new Error("não achei este negócio no Google Maps");
  }
  const doDono = (p: NonNullable<Detalhes["photos"]>[number]) => {
    const autor = nomeNormalizado(p.authorAttributions?.[0]?.displayName ?? "");
    const nome = nomeNormalizado(n.nome);
    return autor.length > 3 && (nome.includes(autor) || autor.includes(nome));
  };
  const lista = (lugar.photos ?? []).filter((p) => p.name);
  const ordem = [...lista.filter(doDono), ...lista.filter((p) => !doDono(p))].slice(0, quantas);
  const baixadas = await Promise.all(
    ordem.map(async (p) => {
      try {
        const m = await pedir<{ photoUri?: string }>(`${base}/${p.name}/media?maxWidthPx=1600&skipHttpRedirect=true`);
        if (!m.photoUri) return null;
        return await guardarFoto(n.id, await baixar(m.photoUri), { tipo: "foto", origem: "google", credito: p.authorAttributions?.[0]?.displayName ?? null });
      } catch {
        return null;
      }
    }),
  );
  const fotos = baixadas.filter((f): f is Foto => !!f);
  return { fotos, falhou: !!ordem.length && !fotos.length, horario: resumirHorario(lugar.regularOpeningHours?.weekdayDescriptions) };
}

// ------------------------------------------------------------------ juntar tudo

/** Refaz as cores: logo primeiro; sem logo, as postagens do Instagram. */
async function paletaDas(negocioId: string, fotos: Foto[]) {
  const base = fotos.filter((f) => f.tipo === "logo");
  const usar = base.length ? base : fotos.filter((f) => f.origem === "instagram").slice(0, 9);
  const bufs = (await Promise.all(usar.map((f) => lerFoto(negocioId, f.arquivo)))).filter((b): b is Buffer => !!b);
  return bufs.length ? (await paletaDe(bufs).catch(() => [])).join(",") : "";
}

export async function salvarFotos(negocioId: string, fotos: Foto[], extra: { midiaEm?: Date; midiaAviso?: string | null; instagramTexto?: string; horario?: string } = {}) {
  const lista = fotos.slice(0, MAX_FOTOS);
  return db.briefing.update({ where: { negocioId }, data: { midia: JSON.stringify(lista), paleta: await paletaDas(negocioId, lista), ...extra } });
}

/** Baixa os links do briefing que ainda não foram baixados e esquece os que saíram da lista. */
export async function sincronizarLinks(negocioId: string): Promise<string[]> {
  const b = await garantirBriefing(negocioId);
  const links = listaDeLinks(b.linksFotos);
  const ficam = lerFotos(b.midia).filter((f) => f.origem !== "link" || links.includes(f.fonte ?? ""));
  const avisos: string[] = [];
  const novas = await Promise.all(
    links
      .filter((l) => !ficam.some((f) => f.fonte === l))
      .map(async (l) => {
        try {
          return await guardarFoto(negocioId, await baixar(l), { tipo: "foto", origem: "link", fonte: l });
        } catch (e) {
          avisos.push(`Link ${l.slice(0, 60)}: ${motivo(e)}.`);
          return null;
        }
      }),
  );
  const boas = novas.filter((f): f is Foto => !!f);
  // Lê de novo antes de gravar: alguém pode ter enviado ou tirado uma foto enquanto os links baixavam.
  const agora = lerFotos((await garantirBriefing(negocioId)).midia);
  const sobram = agora.filter((f) => f.origem !== "link" || links.includes(f.fonte ?? ""));
  if (boas.length || sobram.length !== agora.length) await salvarFotos(negocioId, [...sobram, ...boas]);
  return avisos;
}

/**
 * Busca logo, fotos, bio e horário no Instagram e no Google. Cada fonte que falha
 * vira aviso; a outra segue. As fotos enviadas à mão e as de link ficam.
 */
export async function coletarFotos(negocioId: string): Promise<{ achadas: number; avisos: string[] }> {
  const n = await db.negocio.findUnique({ where: { id: negocioId }, select: { id: true, nome: true, cidade: true, telefone: true, whatsapp: true, placeId: true, instagram: true, site: true } });
  if (!n) throw new Error("Negócio não encontrado.");
  const avisos: string[] = [];
  const usuario = usuarioInstagram(n.instagram, n.site);

  const instagram = async () => {
    if (!usuario) {
      avisos.push("Instagram: este lead não tem @ cadastrado (preencha em Editar dados).");
      return null;
    }
    if (!(await instagramLigado())) {
      avisos.push("Instagram: ligue em Conexões → Instagram para buscar sozinho, ou envie o logo e as fotos aqui.");
      return null;
    }
    try {
      const p = await perfilInstagram(usuario);
      const fonte = `instagram.com/${p.usuario}`;
      const logo = p.fotoPerfil ? await guardarFoto(negocioId, await baixar(p.fotoPerfil), { tipo: "logo", origem: "instagram", fonte }).catch(() => null) : null;
      const posts = await Promise.all(p.posts.slice(0, 9).map(async (x) => guardarFoto(negocioId, await baixar(x.url), { tipo: "foto", origem: "instagram", fonte: x.link ?? fonte }).catch(() => null)));
      const texto = [p.nome && `Nome no perfil: ${p.nome}`, p.bio && `Bio: ${p.bio}`, ...p.posts.slice(0, 6).map((x) => x.legenda && `Legenda: ${x.legenda.replace(/\s+/g, " ").slice(0, 300)}`)].filter(Boolean).join("\n");
      const fotos = [logo, ...posts].filter((f): f is Foto => !!f);
      const falhou = !fotos.length && !!(p.fotoPerfil || p.posts.length);
      if (falhou) avisos.push("Instagram: as fotos não baixaram agora. Tente de novo em alguns minutos.");
      return { fotos, falhou, texto };
    } catch (e) {
      avisos.push(`Instagram: ${e instanceof InstagramErro ? e.message : motivo(e)}`);
      return null;
    }
  };
  const google = async () => {
    try {
      const g = await doGoogle(n, 8);
      if (!g.fotos.length) avisos.push(g.falhou ? "Google: as fotos não baixaram agora. Tente de novo em alguns minutos." : "Google: este negócio não tem fotos lá.");
      return g;
    } catch (e) {
      avisos.push(`Google: ${motivo(e)}.`);
      return null;
    }
  };
  const [ig, gg] = await Promise.all([instagram(), google()]);
  // Lê só agora: alguém pode ter enviado ou tirado uma foto durante a busca.
  const b = await garantirBriefing(negocioId);
  // Fonte que falhou agora mantém o que já tinha trazido antes.
  const mantidas = lerFotos(b.midia).filter((f) => f.origem === "envio" || f.origem === "link" || (f.origem === "instagram" && (!ig || ig.falhou)) || (f.origem === "google" && (!gg || gg.falhou)));
  const temLogo = mantidas.some((f) => f.tipo === "logo");
  const doIg = (ig?.fotos ?? []).filter((f) => !(temLogo && f.tipo === "logo"));
  await salvarFotos(negocioId, [...mantidas, ...doIg, ...(gg?.fotos ?? [])], {
    midiaEm: new Date(),
    midiaAviso: avisos.length ? avisos.join("\n") : null,
    ...(ig ? { instagramTexto: ig.texto } : {}),
    ...(gg?.horario && !b.horario.trim() ? { horario: gg.horario } : {}),
  });
  return { achadas: (ig?.fotos.length ?? 0) + (gg?.fotos.length ?? 0), avisos };
}
