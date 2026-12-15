import { erro, rota } from "@/lib/api";
import { lerFoto } from "@/lib/sites/fotos";

export const dynamic = "force-dynamic";

/** Miniaturas do briefing no painel. Login do painel ou Authorization: Bearer gar_… */
export const GET = rota<{ negocio: string; arquivo: string }>(async (_req, _q, { negocio, arquivo }) => {
  const dados = await lerFoto(negocio, arquivo);
  if (!dados) return erro(404, "nao_encontrado", "Foto não encontrada.");
  return new Response(new Uint8Array(dados), { headers: { "content-type": "image/webp", "cache-control": "private, max-age=604800, immutable", "x-content-type-options": "nosniff" } });
});
