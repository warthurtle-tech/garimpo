import "server-only";

import { configConversa, salvarConversa, type ConfigConversa } from "@/lib/config";
import { db } from "@/lib/db";
import { checarTexto, type Violacao } from "@/lib/lista-negra";
import { avancarEtapa, registrarEvento, type Autor } from "@/lib/negocios";
import { salvarMidia } from "@/lib/midia";
import { inicioDoDia, pareceAutomatica, pedidoExplicito, respostaAutomatica } from "@/lib/regras";
import { mesmoNumero, variantes } from "@/lib/telefone";
import { ErroVoz, falar, transcrever } from "@/lib/voz";
import { whatsapp, type Recebida } from "@/lib/whatsapp";
import { foiDoBot, marcarComoDoBot } from "@/lib/bot/avisos";

/**
 * Conversa: o único caminho de envio. Toda mensagem passa pelas travas, na
 * ordem: pausado, conversa parada, descartado, sem WhatsApp, modo teste,
 * limite diário, espaçamento entre primeiras mensagens, lista negra e conexão.
 */

export type Bloqueio =
  | "nao_encontrado"
  | "pausado"
  | "conversa_parada"
  | "descartado"
  | "sem_whatsapp"
  | "modo_teste"
  | "limite_diario"
  | "espacamento"
  | "lista_negra"
  | "sem_provedor"
  | "desconectado"
  | "sem_voz"
  | "fora_do_horario";

export class EnvioBloqueado extends Error {
  constructor(
    readonly motivo: Bloqueio,
    mensagem: string,
    readonly extra: { liberaEm?: string | null; violacoes?: Violacao[] } = {},
  ) {
    super(mensagem);
  }
}

export const enviosDeHoje = () => db.evento.count({ where: { tipo: "MENSAGEM_ENVIADA", porAgente: true, criadoEm: { gte: inicioDoDia() } } });

type Alvo = { whatsapp: string | null; whatsappJid?: string | null; semWhatsapp: boolean; conversaPausada: boolean; etapa: string };

async function travas(c: ConfigConversa, n: Alvo, primeira: boolean, manual: boolean): Promise<EnvioBloqueado | null> {
  const { lerTravas, dentroDoHorario } = await import("@/lib/travas");
  const t = await lerTravas();
  if (c.pausado && !manual) return new EnvioBloqueado("pausado", "A conversa automática está pausada. Ligue em Conversas → Travas.");
  if (n.conversaPausada) return new EnvioBloqueado("conversa_parada", "A conversa com este negócio está parada (pediu para parar, pediu uma pessoa ou foi parada à mão).");
  if (n.etapa === "DESCARTADO") return new EnvioBloqueado("descartado", "Negócio descartado. Volte a etapa para conversar.");
  if ((!n.whatsapp && !n.whatsappJid) || n.semWhatsapp) return new EnvioBloqueado("sem_whatsapp", "Este negócio não tem WhatsApp.");
  if (c.somenteTeste && !mesmoNumero(n.whatsapp, c.numerosTeste)) return new EnvioBloqueado("modo_teste", "Modo teste ligado: só envia para os números de teste.");
  if (!manual && !dentroDoHorario(t.horario)) return new EnvioBloqueado("fora_do_horario", `Fora do horário de envio (${t.horario.inicio} às ${t.horario.fim}). Mude em Travas.`);
  if (!manual && t.limiteDia.ligado && (await enviosDeHoje()) >= c.limiteDia) return new EnvioBloqueado("limite_diario", `Limite de ${c.limiteDia} envios por dia atingido.`);
  if (primeira && !manual && t.espacamento.ligado && c.proximoEnvioEm && new Date(c.proximoEnvioEm) > new Date()) {
    return new EnvioBloqueado("espacamento", "Espaçamento entre primeiras mensagens: aguarde.", { liberaEm: c.proximoEnvioEm });
  }
  return null;
}

export type SituacaoEnvio = { pode: boolean; primeira: boolean; motivo?: Bloqueio; mensagem?: string; liberaEm?: string | null };

/** `manual`: vale para quem escreve no painel, que só esbarra nas travas que pegam todo mundo. */
export async function situacaoEnvio(negocioId: string, manual = false): Promise<SituacaoEnvio> {
  const [c, n] = await Promise.all([configConversa(), carregar(negocioId)]);
  if (!n) return { pode: false, primeira: false, motivo: "nao_encontrado", mensagem: "Negócio não encontrado." };
  const primeira = n._count.eventos === 0;
  const b = await travas(c, n, primeira, manual);
  return b ? { pode: false, primeira, motivo: b.motivo, mensagem: b.message, liberaEm: b.extra.liberaEm ?? null } : { pode: true, primeira };
}

const carregar = (id: string) =>
  db.negocio.findUnique({
    where: { id },
    select: { id: true, whatsapp: true, whatsappJid: true, semWhatsapp: true, conversaPausada: true, etapa: true, _count: { select: { eventos: { where: { tipo: "MENSAGEM_ENVIADA" } } } } },
  });

/**
 * Envia. `manual` = uma pessoa no painel apertou enviar: ignora pausa, limite
 * diário e espaçamento (as travas de robô), mas nunca a lista negra, o modo
 * teste nem o pedido de parar.
 */
export type OpcoesEnvio = {
  manual?: boolean;
  ignorarListaNegra?: boolean;
  /** Vira nota de voz com a Voz ligada em Conexões (o texto fica como transcrição). */
  emAudio?: boolean;
  /** Escrita pela IA: aparece marcada e conta os tokens. */
  porIa?: boolean;
  tokens?: number | null;
  /** Áudio gravado no navegador (já em ogg/opus): vai como nota de voz, sem gerar voz. */
  audioPronto?: { audio: Buffer; mime: string; ptt?: boolean; transcricao?: string | null } | null;
  /** Quanto tempo mostrar "digitando" antes da mensagem (o bot calcula pelo tamanho). */
  digitandoMs?: number;
};

export async function enviarMensagem(negocioId: string, texto: string, autor: Autor, opcoes: OpcoesEnvio = {}) {
  const manual = !!opcoes.manual;
  const [c, n] = await Promise.all([configConversa(), carregar(negocioId)]);
  if (!n) throw new EnvioBloqueado("nao_encontrado", "Negócio não encontrado.");
  const primeira = n._count.eventos === 0;
  const b = await travas(c, n, primeira, manual);
  if (b) throw b;

  if (!opcoes.ignorarListaNegra) {
    const lista = await checarTexto(texto);
    if (!lista.ok) {
      throw new EnvioBloqueado("lista_negra", `O texto tem ${lista.violacoes.length === 1 ? "um termo" : `${lista.violacoes.length} termos`} da lista negra: ${lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")}.`, { violacoes: lista.violacoes });
    }
  }

  const cliente = await whatsapp();
  if (!cliente) throw new EnvioBloqueado("sem_provedor", "Nenhum WhatsApp ligado. Escolha um em Conexões.");
  if ((await cliente.situacao()).estado !== "conectado") throw new EnvioBloqueado("desconectado", "O WhatsApp não está conectado.");

  let destino = n.whatsappJid;
  if (!destino) {
    destino = await cliente.verificar(n.whatsapp!);
    if (!destino) {
      await db.negocio.update({ where: { id: n.id }, data: { semWhatsapp: true } });
      throw new EnvioBloqueado("sem_whatsapp", "Este número não tem WhatsApp.");
    }
    await db.negocio.update({ where: { id: n.id }, data: { whatsappJid: destino } });
  }

  // A voz é gerada antes de reservar a vaga: se a voz falhar, nada foi gasto.
  let fala: { audio: Buffer; mime: string; arquivo: string } | null = null;
  if (opcoes.audioPronto) fala = { ...opcoes.audioPronto, arquivo: await salvarMidia(opcoes.audioPronto.audio, opcoes.audioPronto.mime) };
  else if (opcoes.emAudio) {
    try {
      const f = await falar(texto, { tipo: "voz", negocioId });
      fala = { ...f, arquivo: await salvarMidia(f.audio, f.mime) };
    } catch (e) {
      throw new EnvioBloqueado("sem_voz", e instanceof ErroVoz ? e.message : `Não deu para gerar a voz: ${e instanceof Error ? e.message : e}`);
    }
  }

  // Reserva a vaga da primeira mensagem antes de enviar.
  if (primeira && !manual && (await import("@/lib/travas").then((m) => m.lerTravas())).espacamento.ligado) {
    const min = Math.max(30, c.intervaloMinSeg);
    const max = Math.max(min, c.intervaloMaxSeg);
    await salvarConversa({ proximoEnvioEm: new Date(Date.now() + (min + Math.random() * (max - min)) * 1000).toISOString() });
  }

  const r = fala ? await cliente.enviarAudio(destino, fala.audio, fala.mime) : await cliente.enviar(destino, texto, { primeira, digitandoMs: opcoes.digitandoMs });
  // O webhook devolve este envio como "enviada por mim": não é o dono digitando.
  marcarComoDoBot(r.id);
  const evento = await db.$transaction(async (tx) => {
    const e = await registrarEvento(
      {
        negocioId: n.id,
        ...autor,
        tipo: "MENSAGEM_ENVIADA",
        texto: fala ? "[áudio]" : texto,
        externoId: r.id,
        porAgente: !manual,
        criadoEm: r.em,
        porIa: opcoes.porIa,
        tokens: opcoes.tokens ?? null,
        ...(fala ? { midia: "audio", midiaArquivo: fala.arquivo, transcricao: opcoes.audioPronto ? (opcoes.audioPronto.transcricao ?? null) : texto } : {}),
      },
      tx,
    );
    await tx.negocio.updateMany({ where: { id: n.id, contatadoEm: null }, data: { contatadoEm: new Date() } });
    await avancarEtapa(n.id, "CONTATADO", autor, tx);
    return e;
  });
  // Você respondeu pelo painel: o bot sai da conversa (o eco do webhook não chega a pausar, porque o envio já está registrado)
  if (autor.agente === "VOCE") {
    const { configBot } = await import("@/lib/bot/config");
    if ((await configBot()).ligado) {
      const { donoEscreveu } = await import("@/lib/bot/fila");
      const jaRespondeu = await db.evento.count({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA" } });
      await donoEscreveu(n.id, jaRespondeu === 0).catch((e: unknown) => console.error("[bot] pausar após envio do painel:", e));
    }
  }
  return { eventoId: evento.id, externoId: r.id, enviadaEm: evento.criadoEm, primeira };
}

/**
 * Aprova um rascunho da IA. Ele sai da lista antes do envio: dois cliques (ou o painel e um
 * agente juntos) não mandam a mesma mensagem duas vezes. Se não sair, volta para a lista.
 * null = o rascunho não existe mais.
 */
export async function enviarRascunho(id: string, editado: string | undefined, autor: Autor, opcoes: Pick<OpcoesEnvio, "manual" | "emAudio">) {
  const r = await db.evento.findUnique({ where: { id } });
  if (r?.tipo !== "RASCUNHO_IA" || !(await db.evento.deleteMany({ where: { id, tipo: "RASCUNHO_IA" } })).count) return null;
  const texto = editado ?? r.texto.trim();
  try {
    return await enviarMensagem(r.negocioId, texto, autor, { ...opcoes, porIa: texto === r.texto.trim(), tokens: r.tokens });
  } catch (e) {
    if (!(await db.evento.count({ where: { negocioId: r.negocioId, tipo: "RASCUNHO_IA" } }))) await db.evento.create({ data: r });
    throw e;
  }
}

/** Áudio que chegou: guarda o arquivo e transcreve (se houver Transcrição ligada). */
async function processarAudio(a: NonNullable<Recebida["audio"]>, negocioId: string | null = null): Promise<{ arquivo: string | null; transcricao: string | null }> {
  let dados: Buffer | null = null;
  try {
    dados = a.base64 ? Buffer.from(a.base64, "base64") : a.buscar ? await a.buscar() : null;
  } catch (e) {
    console.error("[conversa] áudio não baixou:", e instanceof Error ? e.message : e);
  }
  if (!dados?.length) return { arquivo: null, transcricao: null };
  const arquivo = await salvarMidia(dados, a.mime).catch(() => null);
  let transcricao: string | null = null;
  try {
    transcricao = (await transcrever(dados, a.mime, { tipo: "transcricao", negocioId }))?.trim() || null;
  } catch (e) {
    console.error("[conversa] transcrição falhou:", e instanceof Error ? e.message : e);
  }
  return { arquivo, transcricao };
}

/** Transcreve de novo um áudio já guardado (botão "Transcrever" e API). */
export async function retranscrever(eventoId: string) {
  const { lerMidia } = await import("@/lib/midia");
  const e = await db.evento.findUnique({ where: { id: eventoId }, select: { midiaArquivo: true, negocioId: true } });
  const m = e?.midiaArquivo ? await lerMidia(e.midiaArquivo) : null;
  if (!m) throw new Error("Este evento não tem áudio guardado.");
  const t = await transcrever(m.dados, m.mime, { tipo: "transcricao", negocioId: e!.negocioId });
  if (t === null) throw new Error("Nenhuma Transcrição ligada. Conecte uma em Conexões → Transcrição.");
  await db.evento.update({ where: { id: eventoId }, data: { transcricao: t } });
  return t;
}

/** Quem mandou mensagem e não está na esteira: vai para "Todas as conversas". */
async function gravarAvulsa(m: Recebida, conteudo: { texto: string; midia: string | null; arquivo: string | null; transcricao: string | null }, quando: Date) {
  if (await db.mensagemAvulsa.findUnique({ where: { externoId: m.id }, select: { id: true } })) return "repetida" as const;
  const telefone = m.telefone ?? (m.destino.includes("@s.whatsapp.net") || /^\d+$/.test(m.destino) ? m.destino.split("@")[0] : null);
  const conversa = await db.conversaAvulsa.upsert({
    where: { jid: m.destino },
    update: { ultimaEm: quando, ...(m.nome && !m.deMim ? { nome: m.nome } : {}), ...(telefone ? { telefone } : {}), ...(m.deMim ? { naoLidas: 0 } : { naoLidas: { increment: 1 } }) },
    create: { jid: m.destino, telefone, nome: m.deMim ? null : (m.nome ?? null), ultimaEm: quando, naoLidas: m.deMim ? 0 : 1 },
  });
  await db.mensagemAvulsa.create({
    data: {
      conversaId: conversa.id,
      externoId: m.id,
      deMim: m.deMim,
      texto: conteudo.texto.slice(0, 4000),
      midia: conteudo.midia,
      midiaArquivo: conteudo.arquivo,
      transcricao: conteudo.transcricao,
      automatica: !m.deMim && pareceAutomatica(conteudo.texto),
      criadoEm: quando,
    },
  });
  return "avulsa" as const;
}

/** Grava a mensagem que chegou no negócio certo e move a etapa. Número novo vira card (com o bot ligado) ou conversa avulsa. */
export async function receberMensagem(m: Recebida): Promise<"gravada" | "repetida" | "sem_negocio" | "avulsa" | "ignorada"> {
  if (await db.evento.findUnique({ where: { externoId: m.id }, select: { id: true } })) return "repetida";
  const { configBot } = await import("@/lib/bot/config");
  const bot = await configBot();
  const numero = m.telefone ?? (m.destino.endsWith("@s.whatsapp.net") ? m.destino.split("@")[0] : null);
  if (bot.ignorarNumeros.length && mesmoNumero(numero, bot.ignorarNumeros)) return "ignorada";

  // Enviada por mim: o WhatsApp devolve no webhook também o que o sistema mandou. Espera o envio ser
  // registrado (o envio pode estar terminando) e só depois decide se foi o dono digitando no celular.
  if (m.deMim) {
    await new Promise((r) => setTimeout(r, 6000));
    if (foiDoBot(m.id) || (await db.evento.findUnique({ where: { externoId: m.id }, select: { id: true } }))) return "repetida";
  }

  const vs = variantes(numero ?? m.destino.split("@")[0]);
  let n = await db.negocio.findFirst({
    where: { OR: [{ whatsappJid: m.destino }, ...(vs.length ? [{ whatsapp: { in: vs } }] : [])] },
    orderBy: { criadoEm: "asc" },
    select: { id: true, whatsappJid: true },
  });
  const quando = Number.isFinite(m.em.getTime()) && m.em.getTime() <= Date.now() ? m.em : new Date();

  // Áudio: arquivo + transcrição. As regras (automática, parar, humano) rodam sobre o texto transcrito.
  const audio = m.audio ? await processarAudio(m.audio, n?.id ?? null) : null;
  const midia = audio ? { midia: "audio", midiaArquivo: audio.arquivo, transcricao: audio.transcricao } : {};
  const texto = audio?.transcricao ?? m.texto;

  // Quem chamou e não está na esteira vira card em "Novo contato" (com o histórico da conversa avulsa, se houver).
  if (!n && !m.deMim && bot.ligado) {
    const { criarNegocio } = await import("@/lib/negocios");
    const avulsa = await db.conversaAvulsa.findUnique({ where: { jid: m.destino }, select: { id: true } });
    if (avulsa) {
      await gravarAvulsa(m, { texto: audio ? "[áudio]" : m.texto, midia: audio ? "audio" : null, arquivo: audio?.arquivo ?? null, transcricao: audio?.transcricao ?? null }, quando);
      const id = await avulsaParaNegocio(avulsa.id, m.nome ?? null, { agente: "CONVERSA" });
      const { agendarBot } = await import("@/lib/bot/fila");
      await agendarBot(id, quando);
      return "gravada";
    }
    const r = await criarNegocio({ nome: (m.nome || "").trim() || `WhatsApp ${numero ?? m.destino.split("@")[0]}`, whatsapp: numero, origem: "whatsapp" }, { agente: "CONVERSA" });
    n = { id: r.negocio.id, whatsappJid: null };
  }

  if (!n) return gravarAvulsa(m, { texto: audio ? "[áudio]" : m.texto, midia: audio ? "audio" : null, arquivo: audio?.arquivo ?? null, transcricao: audio?.transcricao ?? null }, quando);
  const negocioId = n.id;
  const jid = n.whatsappJid ? {} : { whatsappJid: m.destino };

  if (m.deMim) {
    // "#bot" na conversa: o dono devolve a conversa para o bot (a mensagem não vira histórico).
    if (bot.ligado && texto.trim().toLowerCase() === "#bot") {
      const { retomarBot } = await import("@/lib/bot/fila");
      await retomarBot(negocioId, "Você mandou #bot pelo celular.");
      return "gravada";
    }
    const jaRespondeu = await db.evento.count({ where: { negocioId, tipo: "RESPOSTA_RECEBIDA" } });
    await db.$transaction(async (tx) => {
      await registrarEvento({ negocioId, agente: "VOCE", tipo: "MENSAGEM_ENVIADA", texto: audio ? "[áudio]" : m.texto, externoId: m.id, criadoEm: quando, ...midia }, tx);
      if (!n.whatsappJid) await tx.negocio.update({ where: { id: negocioId }, data: jid });
      await tx.negocio.updateMany({ where: { id: negocioId, contatadoEm: null }, data: { contatadoEm: quando } });
      await avancarEtapa(negocioId, "CONTATADO", { agente: "CONVERSA" }, tx);
    });
    if (bot.ligado) {
      const { donoEscreveu } = await import("@/lib/bot/fila");
      await donoEscreveu(negocioId, jaRespondeu === 0);
    }
    return "gravada";
  }

  const [anteriores, nossa] = await Promise.all([
    db.evento.count({ where: { negocioId, tipo: "RESPOSTA_RECEBIDA" } }),
    db.evento.findFirst({ where: { negocioId, tipo: "MENSAGEM_ENVIADA" }, orderBy: { criadoEm: "desc" }, select: { criadoEm: true } }),
  ]);
  // Com o bot ligado, pedido de parar ou de falar com uma pessoa é com ele (encerra ou chama o dono com educação).
  const pedido = bot.ligado || (!audio && pareceAutomatica(texto)) ? null : pedidoExplicito(texto);
  // Um pedido desses vale mesmo que chegue em menos de 10 s: a pressa sozinha não o torna automático.
  const automatica = !pedido && !audio && respostaAutomatica({ texto, primeiraResposta: anteriores === 0, recebidaEm: quando, nossaUltimaEm: nossa?.criadoEm ?? null });
  const pessoal = bot.ligado ? (await db.conversaBot.findUnique({ where: { negocioId }, select: { status: true } }))?.status === "pessoal" : false;

  const evento = await db.$transaction(async (tx) => {
    const e = await registrarEvento({ negocioId, agente: "CONVERSA", tipo: "RESPOSTA_RECEBIDA", texto: audio ? (audio.transcricao ?? "[áudio]") : m.texto, externoId: m.id, automatica, criadoEm: quando, ...midia }, tx);
    await tx.negocio.update({
      where: { id: negocioId },
      data: { ...jid, ...(automatica ? { respostaAutomatica: true } : {}), ...(pedido ? { conversaPausada: true } : {}) },
    });
    if (!automatica && !pessoal) await avancarEtapa(negocioId, "RESPONDEU", { agente: "CONVERSA" }, tx);
    if (pedido) {
      await registrarEvento({ negocioId, agente: "CONVERSA", tipo: "NOTA", texto: pedido === "parar" ? "Pediu para não receber mais mensagens. Conversa parada." : "Pediu para falar com uma pessoa. Conversa parada." }, tx);
    }
    return e;
  });

  if (bot.ligado) {
    // O bot junta as mensagens em sequência: cada mensagem nova empurra a resposta para depois da espera.
    const { agendarBot } = await import("@/lib/bot/fila");
    await agendarBot(negocioId, quando);
    return "gravada";
  }
  // Resposta humana: a IA antiga (se ligada) responde depois de um atraso, sem segurar o webhook.
  if (!automatica && !pedido) {
    const { agendarResposta } = await import("@/lib/ia/agente");
    agendarResposta(negocioId, evento.id, !!audio);
  }
  return "gravada";
}

// ------------------------------------------------------------------ conversas avulsas

/** Envio numa conversa avulsa (fora da esteira): só do painel, com lista negra e modo teste. */
export async function enviarAvulsa(conversaId: string, texto: string, opcoes: { ignorarListaNegra?: boolean; emAudio?: boolean; audioPronto?: OpcoesEnvio["audioPronto"] } = {}) {
  const [c, conv] = await Promise.all([configConversa(), db.conversaAvulsa.findUnique({ where: { id: conversaId } })]);
  if (!conv) throw new EnvioBloqueado("nao_encontrado", "Conversa não encontrada.");
  if (c.somenteTeste && !mesmoNumero(conv.telefone ?? conv.jid.split("@")[0], c.numerosTeste)) throw new EnvioBloqueado("modo_teste", "Modo teste ligado: só envia para os números de teste.");
  if (!opcoes.ignorarListaNegra && texto) {
    const lista = await checarTexto(texto);
    if (!lista.ok) throw new EnvioBloqueado("lista_negra", `O texto tem termo da lista negra: ${lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")}.`, { violacoes: lista.violacoes });
  }
  const cliente = await whatsapp();
  if (!cliente) throw new EnvioBloqueado("sem_provedor", "Nenhum WhatsApp ligado. Escolha um em Conexões.");
  if ((await cliente.situacao()).estado !== "conectado") throw new EnvioBloqueado("desconectado", "O WhatsApp não está conectado.");
  let fala: { audio: Buffer; mime: string; arquivo: string } | null = null;
  if (opcoes.audioPronto) fala = { ...opcoes.audioPronto, arquivo: await salvarMidia(opcoes.audioPronto.audio, opcoes.audioPronto.mime) };
  else if (opcoes.emAudio) {
    try {
      const f = await falar(texto, { tipo: "voz" });
      fala = { ...f, arquivo: await salvarMidia(f.audio, f.mime) };
    } catch (e) {
      throw new EnvioBloqueado("sem_voz", e instanceof Error ? e.message : String(e));
    }
  }
  const r = fala ? await cliente.enviarAudio(conv.jid, fala.audio, fala.mime) : await cliente.enviar(conv.jid, texto, { primeira: false });
  const [mensagem] = await db.$transaction([
    db.mensagemAvulsa.create({ data: { conversaId: conv.id, externoId: r.id, deMim: true, texto: fala ? "[áudio]" : texto, ...(fala ? { midia: "audio", midiaArquivo: fala.arquivo, transcricao: opcoes.audioPronto ? (opcoes.audioPronto.transcricao ?? null) : texto } : {}), criadoEm: r.em } }),
    db.conversaAvulsa.update({ where: { id: conv.id }, data: { ultimaEm: r.em, naoLidas: 0 } }),
  ]);
  return { externoId: r.id, mensagemId: mensagem.id };
}

/** Põe a conversa avulsa na esteira: cria o negócio e leva as mensagens junto. */
export async function avulsaParaNegocio(conversaId: string, nome: string | null, autor: Autor) {
  const conv = await db.conversaAvulsa.findUnique({ where: { id: conversaId }, include: { mensagens: { orderBy: { criadoEm: "asc" } } } });
  if (!conv) throw new Error("Conversa não encontrada.");
  const { criarNegocio } = await import("@/lib/negocios");
  const numero = conv.telefone?.replace(/^55(?=\d{10,11}$)/, "") ?? null;
  const r = await criarNegocio({ nome: (nome || conv.nome || numero || "Contato do WhatsApp").slice(0, 120), whatsapp: numero, origem: "whatsapp" }, autor);
  const ids = conv.mensagens.flatMap((x) => x.externoId ?? []);
  const lidaEm = new Date();
  await db.$transaction(async (tx) => {
    await tx.negocio.update({ where: { id: r.negocio.id }, data: { whatsappJid: conv.jid, contatadoEm: conv.mensagens.find((x) => x.deMim)?.criadoEm ?? null } });
    // Tudo de uma vez: uma consulta por mensagem estourava o tempo da transação em conversa longa
    const ja = new Set<string | null>();
    for (let i = 0; i < ids.length; i += 500) for (const e of await tx.evento.findMany({ where: { externoId: { in: ids.slice(i, i + 500) } }, select: { externoId: true } })) ja.add(e.externoId);
    await tx.evento.createMany({
      data: conv.mensagens
        .filter((x) => !x.externoId || !ja.has(x.externoId))
        .map((x) => ({ negocioId: r.negocio.id, agente: x.deMim ? "VOCE" : "CONVERSA", tipo: x.deMim ? "MENSAGEM_ENVIADA" : "RESPOSTA_RECEBIDA", texto: x.texto, externoId: x.externoId, automatica: x.automatica, criadoEm: x.criadoEm, gravadoEm: x.criadoEm, midia: x.midia, midiaArquivo: x.midiaArquivo, transcricao: x.transcricao, lidaEm })),
    });
    if (conv.mensagens.some((x) => !x.deMim && !x.automatica)) await avancarEtapa(r.negocio.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
    else if (conv.mensagens.some((x) => x.deMim)) await avancarEtapa(r.negocio.id, "CONTATADO", { agente: "CONVERSA" }, tx);
    await tx.conversaAvulsa.delete({ where: { id: conv.id } });
  });
  return r.negocio.id;
}
