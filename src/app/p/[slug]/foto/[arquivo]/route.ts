import { db } from "@/lib/db";
import { arquivosDaPrevia } from "@/lib/previas";
import { lerFoto } from "@/lib/sites/fotos";

export const dynamic = "force-dynamic";

/** Foto de um site montado pela IA: pública, mas só as que esta prévia usa. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string; arquivo: string }> }) {
  const { slug, arquivo } = await params;
  const p = await db.previa.findUnique({ where: { slug }, select: { negocioId: true, valores: true, status: true, expiraEm: true, aConferir: true } });
  const vale = p && p.status !== "DESCARTADA" && (p.aConferir || p.expiraEm >= new Date()) && arquivosDaPrevia(p.valores).includes(arquivo);
  const dados = vale ? await lerFoto(p.negocioId, arquivo) : null;
  if (!dados) return new Response("Não encontrada", { status: 404 });
  return new Response(new Uint8Array(dados), { headers: { "content-type": "image/webp", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff", "x-robots-tag": "noindex" } });
}
