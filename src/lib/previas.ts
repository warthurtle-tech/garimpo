import "server-only";

import { aleatorio } from "@/lib/cripto";
import { configGeral, enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { aplicarTrocas, preencher, valoresDoNegocio, type Troca } from "@/lib/modelos";
import { avancarEtapa, registrarEvento, type Autor } from "@/lib/negocios";

const slugDe = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "previa";

/** Cria a prévia do modelo para o negócio. Com html, a página é só dele (site montado pela IA) e o modelo serve de rótulo. */
export async function gerarPrevia(negocioId: string, modeloId: string, valores: Record<string, string>, autor: Autor, html?: string) {
  const [n, m, geral] = await Promise.all([
    db.negocio.findUnique({ where: { id: negocioId }, select: { id: true, nome: true } }),
    db.modelo.findUnique({ where: { id: modeloId }, select: { id: true, nome: true } }),
    configGeral(),
  ]);
  if (!n) throw new Error("Negócio não encontrado.");
  if (!m) throw new Error("Modelo não encontrado.");
  const slug = `${slugDe(n.nome)}-${aleatorio(4).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "x"}`;
  const previa = await db.previa.create({
    data: {
      slug,
      modeloId: m.id,
      negocioId: n.id,
      valores: JSON.stringify(valores ?? {}),
      html: html ?? null,
      expiraEm: new Date(Date.now() + Math.max(1, geral.validadePreviaDias) * 86_400_000),
    },
  });
  await registrarEvento({ negocioId: n.id, ...autor, tipo: "PREVIA_GERADA", texto: html ? "Site montado pela IA a partir do briefing" : `Prévia gerada com o modelo "${m.nome}"` });
  await avancarEtapa(n.id, "PREVIA_PRONTA", autor);
  // Cloudflare Pages com "publicar sozinho": a prévia já nasce no ar lá (falha não impede a prévia local).
  try {
    const cf = await import("@/lib/cloudflare-pages");
    if ((await cf.configPages())?.automatico) {
      const { link } = await cf.publicarPrevia(previa.id);
      return { ...previa, linkPublico: link };
    }
  } catch (e) {
    await registrarEvento({ negocioId: n.id, ...autor, tipo: "NOTA", texto: `Não publiquei a prévia no Cloudflare: ${e instanceof Error ? e.message : String(e)}` }).catch(() => null);
  }
  return previa;
}

export async function linkDaPrevia(slug: string, req?: Request) {
  // Publicada no Cloudflare Pages: o cliente recebe o link de lá.
  const p = await db.previa.findUnique({ where: { slug }, select: { linkPublico: true } });
  return p?.linkPublico || `${await enderecoPublico(req)}/p/${slug}`;
}

/** Variáveis de foto de um site da IA: {{logo}}, {{foto_1}}… (o valor guardado é o nome do arquivo). */
const RE_FOTO = /^(logo|foto_\d+)$/;
export function arquivosDaPrevia(valores: string): string[] {
  try {
    return Object.entries(JSON.parse(valores) as Record<string, string>).filter(([k]) => RE_FOTO.test(k)).map(([, v]) => v);
  } catch {
    return [];
  }
}

/**
 * HTML final da prévia (null se não existe; "expirada" depois do prazo).
 * baseFotos: de onde as fotos do site saem (no Cloudflare, da pasta ao lado do index.html).
 */
export async function renderizarPrevia(slug: string, contarVisita = false, baseFotos = `/p/${slug}/foto/`): Promise<string | null | "expirada"> {
  const p = await db.previa.findUnique({ where: { slug }, include: { modelo: true, negocio: true } });
  if (!p || p.status === "DESCARTADA") return null;
  if (p.expiraEm < new Date()) return "expirada";
  if (contarVisita) await db.previa.update({ where: { id: p.id }, data: { visitas: { increment: 1 }, vistaEm: new Date() } }).catch(() => null);
  let extra: Record<string, string> = {};
  try {
    extra = JSON.parse(p.valores);
  } catch {
    /* valores inválidos: só os do negócio */
  }
  if (p.html) for (const k of Object.keys(extra)) if (RE_FOTO.test(k)) extra[k] = `${baseFotos}${extra[k]}`;
  let trocas: Troca[] = [];
  try {
    trocas = JSON.parse(p.modelo.trocas);
  } catch {
    /* sem trocas */
  }
  const base = valoresDoNegocio(p.negocio);
  const valores = { ...base, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== "")) };
  return p.html ? preencher(p.html, valores) : preencher(aplicarTrocas(p.modelo.html, trocas), valores);
}
