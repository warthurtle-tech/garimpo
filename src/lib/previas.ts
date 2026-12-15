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

/** Cloudflare Pages com "publicar sozinho": a prévia já vai para o ar lá (falha não impede a prévia local). */
async function publicarSozinho(previaId: string, negocioId: string, autor: Autor): Promise<string | null> {
  try {
    const cf = await import("@/lib/cloudflare-pages");
    if ((await cf.configPages())?.automatico) return (await cf.publicarPrevia(previaId)).link;
  } catch (e) {
    await registrarEvento({ negocioId, ...autor, tipo: "NOTA", texto: `Não publiquei a prévia no Cloudflare: ${e instanceof Error ? e.message : String(e)}` }).catch(() => null);
  }
  return null;
}

const validade = (dias: number) => new Date(Date.now() + Math.max(1, dias) * 86_400_000);

/**
 * Cria a prévia do modelo para o negócio. Com html, a página é só dele (site montado
 * pela IA), o modelo serve de rótulo e ela fica esperando aprovação (aprovarSite).
 */
export async function gerarPrevia(negocioId: string, modeloId: string, valores: Record<string, string>, autor: Autor, html?: string, ia?: string) {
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
      aConferir: !!html,
      ia: ia ?? null,
      expiraEm: validade(geral.validadePreviaDias),
    },
  });
  await registrarEvento({ negocioId: n.id, ...autor, tipo: "PREVIA_GERADA", texto: html ? `Site montado pela IA${ia ? ` (${ia})` : ""} a partir do briefing, esperando aprovação` : `Prévia gerada com o modelo "${m.nome}"` });
  if (html) return previa;
  await avancarEtapa(n.id, "PREVIA_PRONTA", autor);
  const link = await publicarSozinho(previa.id, n.id, autor);
  return link ? { ...previa, linkPublico: link } : previa;
}

/**
 * Alguém olhou o site da IA e liberou: o lead vai para "Prévia pronta" (onde o bot
 * pode chamar), a validade começa a contar e o link passa a valer para envio.
 * As outras versões que esperavam aprovação são descartadas.
 */
export async function aprovarSite(previaId: string, autor: Autor): Promise<{ negocioId: string }> {
  const [p, geral] = await Promise.all([db.previa.findUnique({ where: { id: previaId }, select: { negocioId: true, status: true } }), configGeral()]);
  if (!p || p.status === "DESCARTADA") throw new Error("Este site foi descartado. Gere outro.");
  // O status volta a rascunho: antes da aprovação ninguém recebeu este link.
  const r = await db.previa.updateMany({ where: { id: previaId, aConferir: true, status: { not: "DESCARTADA" } }, data: { aConferir: false, status: "RASCUNHO", expiraEm: validade(geral.validadePreviaDias) } });
  if (!r.count) return { negocioId: p.negocioId };
  await db.previa.updateMany({ where: { negocioId: p.negocioId, aConferir: true }, data: { status: "DESCARTADA" } });
  await registrarEvento({ negocioId: p.negocioId, ...autor, tipo: "NOTA", texto: "Site aprovado." });
  await avancarEtapa(p.negocioId, "PREVIA_PRONTA", autor);
  await publicarSozinho(previaId, p.negocioId, autor);
  return { negocioId: p.negocioId };
}

/** Link para mandar ao cliente. Site esperando aprovação não sai: vale a última prévia liberada, se houver. */
export async function linkDaPrevia(slug: string, req?: Request) {
  const campos = { slug: true, linkPublico: true, aConferir: true, negocioId: true } as const;
  let p = await db.previa.findUnique({ where: { slug }, select: campos });
  if (p?.aConferir) {
    p = await db.previa.findFirst({ where: { negocioId: p.negocioId, aConferir: false, status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "desc" }, select: campos });
    if (!p) throw new Error("O site ainda espera aprovação.");
  }
  // Publicada no Cloudflare Pages: o cliente recebe o link de lá.
  return p?.linkPublico || `${await enderecoPublico(req)}/p/${p?.slug ?? slug}`;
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
  // Esperando aprovação não vence: a validade conta a partir do "Aprovar".
  if (!p.aConferir && p.expiraEm < new Date()) return "expirada";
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
