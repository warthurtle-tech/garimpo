import { db } from "@/lib/db";
import { paginaSimples, respostaHtmlIsolada } from "@/lib/html-seguro";
import { aplicarTrocas, preencher, VARIAVEIS, type Troca } from "@/lib/modelos";
import { usuarioAtual } from "@/lib/sessao";
import { lerJson } from "@/lib/texto";

/** Modelo preenchido com os valores de exemplo (só para quem está no painel). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await usuarioAtual())) return respostaHtmlIsolada(paginaSimples("Entre no painel", "Faça login para ver o modelo."), 401);
  const { id } = await params;
  const m = await db.modelo.findUnique({ where: { id } });
  if (!m) return respostaHtmlIsolada(paginaSimples("Modelo não encontrado", ""), 404);
  const exemplo = { ...Object.fromEntries(VARIAVEIS.map((v) => [v.id, v.exemplo])), ...lerJson<Record<string, string>>(m.exemplo, {}) };
  const html = preencher(aplicarTrocas(m.html, lerJson<Troca[]>(m.trocas, [])), new Proxy(exemplo as Record<string, string>, { get: (o, k: string) => o[k] ?? `[${k}]` }));
  return respostaHtmlIsolada(html);
}
