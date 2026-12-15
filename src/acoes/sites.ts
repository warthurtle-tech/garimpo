"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { CAMPOS_BRIEFING, lerFotos, type CampoBriefing, type Foto, type TextosBriefing } from "@/lib/briefing";
import { conferirTeto } from "@/lib/custos";
import { db } from "@/lib/db";
import { iaLigada } from "@/lib/ia/modelo";
import { aprovarSite } from "@/lib/previas";
import { exigirUsuario } from "@/lib/sessao";
import { garantirBriefing } from "@/lib/sites/briefings";
import { enfileirar, rodarFila } from "@/lib/sites/fila";
import { coletarFotos, guardarFoto, MAX_FOTOS, salvarFotos, sincronizarLinks } from "@/lib/sites/fotos";

/** O que as telas recebem: a mensagem e o briefing como ficou no banco. */
export type RespostaSite = { ok: boolean; mensagem?: string; avisos?: string[]; textos?: TextosBriefing; fotos?: Foto[]; paleta?: string };

const falha = (e: unknown): RespostaSite => ({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });

const esquema = z.object(Object.fromEntries(CAMPOS_BRIEFING.map((c) => [c.id, z.string().max(4000, `${c.rotulo}: texto grande demais.`)])) as Record<CampoBriefing, z.ZodString>);

async function estado(negocioId: string): Promise<Pick<RespostaSite, "textos" | "fotos" | "paleta">> {
  const b = await garantirBriefing(negocioId);
  return { textos: Object.fromEntries(CAMPOS_BRIEFING.map((c) => [c.id, b[c.id]])) as TextosBriefing, fotos: lerFotos(b.midia), paleta: b.paleta };
}

async function gravarTextos(negocioId: string, textos: TextosBriefing) {
  const r = esquema.safeParse(textos);
  if (!r.success) throw new Error(r.error.issues[0].message);
  await garantirBriefing(negocioId);
  await db.briefing.update({ where: { negocioId }, data: { ...r.data, revisadoEm: new Date() } });
}

/** Sem IA ou com o teto do dia estourado, avisa na hora em vez de deixar a fila falhar. */
async function podeGerar() {
  if (!(await iaLigada())) throw new Error("Nenhuma IA ligada. Conecte uma em Conexões → IA.");
  await conferirTeto();
}

export async function salvarBriefing(negocioId: string, textos: TextosBriefing): Promise<RespostaSite> {
  await exigirUsuario();
  try {
    await gravarTextos(negocioId, textos);
    const avisos = await sincronizarLinks(negocioId);
    revalidatePath(`/negocios/${negocioId}`);
    return { ok: true, mensagem: "Briefing salvo.", avisos, ...(await estado(negocioId)) };
  } catch (e) {
    return falha(e);
  }
}

/** Salva o que está na tela e põe o site na fila. */
export async function gerarSiteDoLead(negocioId: string, textos: TextosBriefing): Promise<RespostaSite> {
  const u = await exigirUsuario();
  try {
    await gravarTextos(negocioId, textos);
    await podeGerar();
    const n = await enfileirar([negocioId], u.nome);
    after(rodarFila);
    revalidatePath(`/negocios/${negocioId}`);
    return { ok: true, mensagem: n ? undefined : "Este site já está sendo criado." };
  } catch (e) {
    return falha(e);
  }
}

/** Esteira: só entram os leads que já têm briefing. */
export async function gerarSitesEmLote(ids: string[]): Promise<RespostaSite> {
  const u = await exigirUsuario();
  try {
    const lista = z.array(z.string().max(60)).min(1, "Escolha ao menos um lead.").max(50, "No máximo 50 sites por vez.").parse(ids);
    await podeGerar();
    const com = await db.briefing.findMany({ where: { negocioId: { in: lista } }, select: { negocioId: true } });
    if (!com.length) return { ok: false, mensagem: "Nenhum dos escolhidos tem briefing." };
    const n = await enfileirar(com.map((b) => b.negocioId), u.nome);
    after(rodarFila);
    revalidatePath("/esteira");
    return { ok: true, mensagem: `${n} ${n === 1 ? "site na fila" : "sites na fila"}. Pode fechar a página: eles continuam sendo criados.` };
  } catch (e) {
    return e instanceof z.ZodError ? { ok: false, mensagem: e.issues[0].message } : falha(e);
  }
}

/** "Aprovar" no card ou na Esteira: só depois disso o lead vai para "Prévia pronta". */
export async function aprovarSiteDoLead(previaId: string): Promise<RespostaSite> {
  const u = await exigirUsuario();
  try {
    const { negocioId } = await aprovarSite(z.string().max(60).parse(previaId), { agente: "VOCE", agenteNome: u.nome });
    revalidatePath("/esteira");
    revalidatePath(`/negocios/${negocioId}`);
    revalidatePath("/previas");
    return { ok: true, mensagem: "Site aprovado." };
  } catch (e) {
    return falha(e);
  }
}

// ------------------------------------------------------------------ fotos

export async function buscarFotosDoLead(negocioId: string): Promise<RespostaSite> {
  await exigirUsuario();
  try {
    const { achadas, avisos } = await coletarFotos(negocioId);
    return { ok: true, mensagem: achadas ? `${achadas} ${achadas === 1 ? "imagem encontrada" : "imagens encontradas"}.` : "Nenhuma imagem encontrada.", avisos, ...(await estado(negocioId)) };
  } catch (e) {
    return falha(e);
  }
}

/** Uma imagem por chamada (a tela manda em sequência). */
export async function enviarFotoDoLead(negocioId: string, f: FormData): Promise<RespostaSite> {
  await exigirUsuario();
  try {
    const arq = f.get("arquivo");
    if (!(arq instanceof File) || !arq.size) return { ok: false, mensagem: "Escolha uma imagem." };
    const fotos = lerFotos((await garantirBriefing(negocioId)).midia);
    if (fotos.length >= MAX_FOTOS) return { ok: false, mensagem: `Máximo de ${MAX_FOTOS} imagens por lead. Remova alguma antes.` };
    const tipo = f.get("tipo") === "logo" ? "logo" : "foto";
    const nova = await guardarFoto(negocioId, Buffer.from(await arq.arrayBuffer()), { tipo, origem: "envio" });
    await salvarFotos(negocioId, [nova, ...fotos.map((x) => (tipo === "logo" && x.tipo === "logo" ? { ...x, tipo: "foto" as const } : x))]);
    return { ok: true, ...(await estado(negocioId)) };
  } catch (e) {
    return falha(e);
  }
}

export async function mudarFotoDoLead(negocioId: string, arquivo: string, acao: "logo" | "foto" | "remover"): Promise<RespostaSite> {
  await exigirUsuario();
  try {
    const fotos = lerFotos((await garantirBriefing(negocioId)).midia);
    const novas =
      acao === "remover"
        ? // O arquivo fica no disco: uma prévia já gerada pode estar usando.
          fotos.filter((f) => f.arquivo !== arquivo)
        : fotos.map((f) => (f.arquivo === arquivo ? { ...f, tipo: acao } : acao === "logo" && f.tipo === "logo" ? { ...f, tipo: "foto" as const } : f));
    await salvarFotos(negocioId, novas);
    return { ok: true, ...(await estado(negocioId)) };
  } catch (e) {
    return falha(e);
  }
}
