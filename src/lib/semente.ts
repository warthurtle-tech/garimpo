import "server-only";

import { createHash } from "node:crypto";

import { db } from "@/lib/db";
import { LISTA_INICIAL } from "@/lib/lista-negra";
import { MODELO_EXEMPLO } from "@/lib/modelos";
import { MODELOS_PRONTOS } from "@/lib/modelos-prontos";
import { sincronizarPasta } from "@/lib/skills";

/** O que vem pronto na instalação: lista negra de partida, um modelo de exemplo e as skills da pasta. */
export async function semear() {
  for (const i of LISTA_INICIAL) {
    await db.itemListaNegra.upsert({
      where: { tipo_termo: { tipo: i.tipo, termo: i.termo } },
      update: {},
      create: { termo: i.termo, tipo: i.tipo, substituicao: i.substituicao ?? null, motivo: i.motivo },
    });
  }
  if (!(await db.modelo.count())) {
    await db.modelo.create({ data: { nome: "Exemplo: página de negócio local", slug: "exemplo-negocio-local", html: MODELO_EXEMPLO } });
  }
  await garantirModelosProntos();
  await sincronizarPasta().catch((e) => console.error("[semente] skills:", e));
}

// SHA-256 do HTML dos prontos nas versões anteriores (avaliações inventadas, contador com "NaN", título que quebrava)
const HTML_ANTIGO: Record<string, string[]> = {
  "korely-clinica": ["7d1a0f3f691e3d323ed2300ea71fb374ef1b86473db17a6e81f0e84e4121672c", "ed86ac215609e5197796fda8e980ba856afb34d0bcdd31eb3d2dd2738fa96a60"],
  "korely-editorial": ["33495fc213d90506b904e5a9b8dff7332ee7648635ee17601ec2cba68bf9e0d5", "0027ad000e84daf3442189c5c5966736d03b45720f59bc021f0a5c29350a8525"],
  "korely-bento": ["725a3f8b44f8924fbee3b570ed22aecaf4ae4b757f44471c0b284d81738668b9", "bfa751674a12619d3074685a1fa3ebe67cb1615f42d7bab0dbef8c77ad403843"],
};

/**
 * Põe os modelos prontos (clínica, editorial, bento) uma vez só, inclusive em
 * quem atualizou. Se a pessoa apagar um, ele não volta.
 */
export async function garantirModelosProntos() {
  const marca = await db.config.findUnique({ where: { chave: "modelosProntos" } });
  const feitos: string[] = marca ? JSON.parse(marca.valor) : [];
  // Quem já tinha os prontos sem exemplo próprio ganha o nome do nicho e os dados de exemplo.
  for (const m of MODELOS_PRONTOS) await db.modelo.updateMany({ where: { slug: m.slug, exemplo: "{}" }, data: { exemplo: JSON.stringify(m.exemplo), nome: m.nome } });
  // Conserta quem já tinha o HTML antigo. Modelo que a pessoa editou não é tocado.
  for (const m of MODELOS_PRONTOS) {
    const atual = await db.modelo.findUnique({ where: { slug: m.slug }, select: { html: true } });
    if (atual && HTML_ANTIGO[m.slug]?.includes(createHash("sha256").update(atual.html).digest("hex"))) await db.modelo.update({ where: { slug: m.slug }, data: { html: m.html } });
  }
  const faltam = MODELOS_PRONTOS.filter((m) => !feitos.includes(m.slug));
  if (!faltam.length) return;
  for (const m of faltam) {
    if (!(await db.modelo.findUnique({ where: { slug: m.slug } }))) await db.modelo.create({ data: { nome: m.nome, slug: m.slug, html: m.html, exemplo: JSON.stringify(m.exemplo) } });
  }
  const todos = JSON.stringify([...feitos, ...faltam.map((m) => m.slug)]);
  await db.config.upsert({ where: { chave: "modelosProntos" }, update: { valor: todos }, create: { chave: "modelosProntos", valor: todos } });
}
