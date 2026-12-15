import "server-only";

import { db } from "@/lib/db";
import type { EscolhaIa } from "@/lib/sites/assinaturas";
import { garantirBriefing } from "@/lib/sites/briefings";
import { gerarSite } from "@/lib/sites/gerar";
import { soltarParados } from "@/lib/sites/montador";

/**
 * Fila dos sites: o estado fica no banco (Briefing.siteStatus), então a tela
 * acompanha e nada se perde se a página for fechada. Quem monta está em siteIa:
 * "api" roda aqui, poucos de cada vez; o resto espera o montador do computador
 * vir buscar (src/lib/sites/montador.ts).
 */

const AO_MESMO_TEMPO = 2;
const g = globalThis as unknown as { __filaSites?: Promise<void> | null };

/** Põe na fila quem ainda não está nela. Devolve quantos entraram. */
export async function enfileirar(ids: string[], por: string, ia: EscolhaIa | "api"): Promise<number> {
  let n = 0;
  for (const negocioId of [...new Set(ids)]) {
    await garantirBriefing(negocioId);
    const r = await db.briefing.updateMany({ where: { negocioId, siteStatus: { notIn: ["na_fila", "gerando"] } }, data: { siteStatus: "na_fila", siteEm: new Date(), siteErro: null, sitePor: por, siteIa: ia, siteQuem: null, siteTrabalho: null, siteDados: null, siteTentou: "" } });
    n += r.count;
  }
  return n;
}

async function proximo() {
  for (;;) {
    const b = await db.briefing.findFirst({ where: { siteStatus: "na_fila", siteIa: "api" }, orderBy: { siteEm: "asc" }, select: { id: true, negocioId: true, sitePor: true } });
    if (!b) return null;
    // Só quem conseguir trocar o estado fica com ele.
    const r = await db.briefing.updateMany({ where: { id: b.id, siteStatus: "na_fila" }, data: { siteStatus: "gerando", siteQuem: "api", siteEm: new Date() } });
    if (r.count) return b;
  }
}

async function trabalhar() {
  for (let b = await proximo(); b; b = await proximo()) {
    try {
      await gerarSite(b.negocioId, { agente: "VOCE", agenteNome: b.sitePor });
      await db.briefing.updateMany({ where: { id: b.id }, data: { siteStatus: "pronto", siteEm: new Date(), siteErro: null } });
    } catch (e) {
      const m = (e instanceof Error ? e.message : String(e)).slice(0, 400);
      console.error("[sites]", m);
      await db.briefing.updateMany({ where: { id: b.id }, data: { siteStatus: "erro", siteEm: new Date(), siteErro: m } });
    }
  }
}

/** Esvazia a fila. Chamar de novo enquanto roda não abre outra. */
export function rodarFila(): Promise<void> {
  g.__filaSites ??= (async () => {
    // Parado há muito tempo = o servidor caiu no meio. Não refaz sozinho para não gastar duas vezes.
    await db.briefing.updateMany({ where: { siteStatus: "gerando", siteIa: "api", siteEm: { lt: new Date(Date.now() - 15 * 60_000) } }, data: { siteStatus: "erro", siteErro: "A criação foi interrompida no meio. Clique em Gerar site de novo." } });
    await Promise.all(Array.from({ length: AO_MESMO_TEMPO }, trabalhar));
  })()
    .catch((e) => console.error("[sites] fila:", e))
    .finally(() => {
      g.__filaSites = null;
    });
  return g.__filaSites;
}

/** Retoma o que ficou na fila se o servidor reiniciou (as telas chamam ao abrir). */
export async function retomarFila() {
  await soltarParados();
  if (g.__filaSites) return;
  if (await db.briefing.count({ where: { siteIa: "api", siteStatus: { in: ["na_fila", "gerando"] } } })) void rodarFila();
}
