import "server-only";

import { configBot } from "@/lib/bot/config";
import { configConversa } from "@/lib/config";
import { EnvioBloqueado, enviarMensagem, situacaoEnvio, type Bloqueio } from "@/lib/conversa";
import { db } from "@/lib/db";
import { registrarEvento } from "@/lib/negocios";
import { mesmoNumero } from "@/lib/telefone";

/**
 * Prospecção ativa (o fluxo "abordagem" do n8n, agora pela esteira): manda a
 * primeira mensagem para um card em "Prévia pronta". O ritmo é o de Travas
 * (horário, limite por dia, espaçamento entre primeiras mensagens): o envio
 * não manual passa por todas elas. Quando a pessoa responde, o bot assume com
 * a ficha do card (e o link da prévia) no contexto.
 */

const MASC = /^(studio|st[úu]dio|escrit[óo]rio|consult[óo]rio|instituto|centro|espa[çc]o|grupo|sal[ãa]o|laborat[óo]rio|pronto|restaurante|ateli[êe]|hotel|bar|pet|mercado|supermercado|atacado|posto|cart[óo]rio|col[ée]gio|curso)\b/i;
const FEM = /(cl[íi]nica|odontologia|imobili[áa]ria|academia|loja|farm[áa]cia|pizzaria|barbearia|[óo]tica|padaria|ag[êe]ncia|construtora|escola|pousada|lanchonete|confeitaria|hamburgueria|est[ée]tica|advocacia|arquitetura|contabilidade|empresa|casa|psicologia|nutri[çc][ãa]o|fisioterapia|veterin[áa]ria|cl[íi]nicas)/i;
const artigo = (s: string) => (MASC.test(s) ? "o" : FEM.test(s) ? "a" : "o");
const de = (s: string) => s.replace(/^a /, "da ").replace(/^o /, "do ");
const sorteia = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** As 4 aberturas do n8n, sem exclamação (estilo combinado). */
export function abertura(empresa: string, tipo: string | null, ultimoTipo: number | null) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false }).format(new Date())) % 24;
  const G = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const g2 = G.toLowerCase();
  const t = (tipo || "").toLowerCase();
  const negocio = t && !empresa.toLowerCase().startsWith(t) ? `${artigo(t)} ${t} ${empresa}` : `${artigo(empresa)} ${empresa}`;
  const tipos: Record<number, () => string> = {
    1: () => `${G}, tudo bem? Falo com ${negocio}?`,
    2: () => `Olá, ${g2}, tudo bem? Esse é o contato ${de(negocio)}?`,
    3: () => `Oi, ${g2}, tudo certo? É ${de(negocio)}?`,
    4: () => `${G}, tudo bem? Aqui é o contato ${de(negocio)}?`,
  };
  const num = sorteia([1, 2, 3, 4].filter((n) => n !== ultimoTipo));
  return { texto: tipos[num](), tipo: num };
}

const g = globalThis as unknown as { __botUltimaAbertura?: number };

/** Bloqueios que são deste contato, e não do sistema: a fila passa para o próximo. */
const SO_DESTE = new Set<Bloqueio>(["lista_negra", "sem_whatsapp", "conversa_parada", "descartado"]);
const PULOU = "A prospecção pulou este contato: ";

export async function rodarProspeccao(): Promise<string> {
  const cfg = await configBot();
  if (!cfg.ligado || !cfg.prospeccao.ligada) return "desligada";
  const cc = await configConversa();
  const candidatos = await db.negocio.findMany({
    where: { etapa: "PREVIA_PRONTA", contatadoEm: null, semWhatsapp: false, conversaPausada: false, whatsapp: { not: null }, bot: null },
    orderBy: { etapaEm: "asc" },
    take: 30,
    select: { id: true, nome: true, categoria: true, whatsapp: true },
  });
  const fila = candidatos.filter((c) => !cc.somenteTeste || mesmoNumero(c.whatsapp, cc.numerosTeste));
  if (!fila.length) return "ninguém na fila";
  const autor = { agente: "BOT", agenteNome: cfg.nomeAssistente || "Bot" };
  let barrado = "";
  for (const n of fila) {
    const s = await situacaoEnvio(n.id);
    if (!s.pode) return `aguardando: ${s.mensagem}`;
    const { texto, tipo } = abertura(n.nome.trim(), n.categoria, g.__botUltimaAbertura ?? null);
    try {
      await enviarMensagem(n.id, texto, autor, { porIa: false, digitandoMs: Math.min(7000, 2500 + texto.length * 40) });
    } catch (e) {
      if (!(e instanceof EnvioBloqueado)) throw e;
      barrado = `bloqueado: ${e.message}`;
      if (!SO_DESTE.has(e.motivo)) return barrado;
      // Uma nota só, para o card não encher a cada rodada
      if (!(await db.evento.count({ where: { negocioId: n.id, tipo: "NOTA", texto: { startsWith: PULOU } } }))) await registrarEvento({ negocioId: n.id, ...autor, tipo: "NOTA", texto: PULOU + e.message });
      continue;
    }
    g.__botUltimaAbertura = tipo;
    await db.conversaBot.upsert({
      where: { negocioId: n.id },
      create: { negocioId: n.id, tipo: "prospeccao", ultimaBotEm: new Date(), respondidoAte: new Date() },
      update: { tipo: "prospeccao", ultimaBotEm: new Date() },
    });
    return `abordou ${n.nome}`;
  }
  return barrado;
}
