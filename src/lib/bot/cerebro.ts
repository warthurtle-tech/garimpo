import "server-only";

import { db } from "@/lib/db";
import { chamarIa, type MensagemIa } from "@/lib/ia/modelo";
import { promptDo, type ConfigBot, type Roteiro } from "@/lib/bot/config";
import { aplicarRevisao, conferirReescrita, polirComMarcadores, REGRA_LISTA_NEGRA, regraDaLista, VICIOS_BASE, viciosDaLista, type Vicio } from "@/lib/bot/texto";

/**
 * O cérebro do bot: o mesmo caminho do n8n (Agente → troca de roteiro →
 * resposta vazia → Revisar resposta → lista negra com uma reescrita).
 */

const REVISOR = `Você revisa a resposta que a assistente comercial da empresa vai mandar no WhatsApp, ANTES de ela ser enviada.
Compare o rascunho com o histórico da conversa e com as mensagens novas do lead e corrija só o que estiver errado:
- Ordem: saudação/agradecimento primeiro, pergunta só no último balão, cada balão continua o anterior com sentido.
- Repetição: nada que a assistente já disse no histórico (se apresentar de novo, mandar de novo o mesmo link, agradecer duas vezes, repetir a mesma oferta ou o mesmo recado com outras palavras). Também nada repetido dentro do próprio rascunho.
- Coerência: responde de fato ao que o lead disse por último; não faz pergunta e se despede na mesma resposta; não oferece de novo algo que o lead já aceitou ou recusou.
- Português correto (concordância, "para" e não "pra", "nós/somos" e não "a gente é"), fala dela sempre no feminino.
- Nome: nunca chamar a pessoa pelo nome da empresa (ex: "Sb" de "Sb Odontologia"); Dr./Dra. quando for o caso.
- ${REGRA_LISTA_NEGRA}
- Nada de raciocínio, correção no meio da frase (ex: "…do Norte? Não, …"), inglês ou comentário sobre a resposta.
Não acrescente informação nova (preço, prazo, link, serviço) que não esteja no rascunho. Se o lead só agradeceu ou disse que vai repassar, a resposta deve ser curta.
Formato: devolva SOMENTE a mensagem final, com os balões separados por uma linha contendo só ---, sem marcadores [[...]], sem explicação. Se o rascunho já estiver bom, devolva ele igual.`;

const REESCRITA = (extra: string) => `Você reescreve uma mensagem de WhatsApp que a assistente comercial vai mandar para um cliente, só para tirar frases proibidas.
Mantenha o sentido, o tom, o tamanho, os nomes, os valores, os links, as quebras de linha e as linhas com só ---. Troque só o trecho com a frase proibida por um jeito simples e concreto de dizer a mesma coisa (ou tire o trecho, se ele não diz nada). Não acrescente informação nova, não use emoji e não explique nada.
${REGRA_LISTA_NEGRA}${extra}
Devolva SOMENTE a mensagem reescrita.`;

/** Vícios da lista base + os itens ativos da Lista negra do painel. */
export async function viciosAtivos(): Promise<{ vicios: Vicio[]; extra: string }> {
  const itens = await db.itemListaNegra.findMany({ where: { ativo: true }, select: { termo: true, tipo: true, substituicao: true } });
  return { vicios: [...VICIOS_BASE, ...viciosDaLista(itens)], extra: regraDaLista(itens) };
}

const fusoSP = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  return { texto: `${p.weekday}, ${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`, hora: Number(p.hour) };
};

export function blocoContexto(c: { cfg: ConfigBot; nome: string | null; primeiroNome: string; ficha: string | null; extraListaNegra: string }) {
  const agora = fusoSP();
  const h = agora.hora;
  return [
    "# Contexto desta conversa",
    `- Nome no WhatsApp: ${c.nome || "(sem nome)"}`,
    `- Primeiro nome pra usar: ${c.primeiroNome || "(não use nome; fale de forma neutra)"}`,
    `- Agora: ${agora.texto}`,
    `- Saudação do período: ${h >= 5 && h < 12 ? "bom dia" : h >= 12 && h < 18 ? "boa tarde" : "boa noite"}`,
    `- Horário em que o dono responde pessoalmente: ${c.cfg.horarioDono || "horário comercial"}. Se precisar chamar o dono fora desse horário, diga que retorna no próximo horário de atendimento (sem prometer hora exata e sem falar do dono na terceira pessoa)`,
    `- Palavras proibidas nas suas mensagens: ${REGRA_LISTA_NEGRA}${c.extraListaNegra}`,
    ...(c.ficha ? [`- ${c.ficha}`] : []),
  ].join("\n");
}

/** Gemini quer conversa começando pelo usuário e alternando os papéis. */
export function arrumarTurnos(ms: MensagemIa[]): MensagemIa[] {
  const out: MensagemIa[] = [];
  for (const m of ms) {
    if (!m.texto.trim()) continue;
    const ult = out[out.length - 1];
    if (ult && ult.papel === m.papel) ult.texto += "\n" + m.texto;
    else out.push({ ...m });
  }
  if (out[0]?.papel === "assistente") out.unshift({ papel: "usuario", texto: "[a conversa começou com uma mensagem nossa]" });
  return out;
}

export type Pensamento = { output: string; roteiro: Roteiro; tokens: number; notas: string[]; /** O que o revisor mudou (para conferir se ele vale o custo). */ revisao?: { antes: string; depois: string } };

export async function pensar(p: {
  cfg: ConfigBot;
  negocioId: string;
  roteiro: Roteiro;
  /** Mensagens anteriores (mais antiga primeiro), sem as novas. */
  historico: MensagemIa[];
  /** As mensagens novas do lead, juntas. */
  mensagem: string;
  nome: string | null;
  primeiroNome: string;
  ficha: string | null;
}): Promise<Pensamento> {
  const { vicios, extra } = await viciosAtivos();
  const uso = { tipo: "resposta" as const, negocioId: p.negocioId };
  let tokens = 0;
  const notas: string[] = [];
  const contexto = blocoContexto({ cfg: p.cfg, nome: p.nome, primeiroNome: p.primeiroNome, ficha: p.ficha, extraListaNegra: extra });
  // Memória de 20 trocas (como no n8n)
  // (cada balão é um evento: junta as falas seguidas antes de cortar, senão sobram poucas trocas)
  const memoria = arrumarTurnos(p.historico).slice(-40);

  let roteiro = p.roteiro;
  let output = "";
  for (let rodada = 0; rodada < 2; rodada++) {
    const sistema = `${await promptDo(roteiro)}\n\n${contexto}`;
    // Resposta vazia: tenta de novo (até 3 vezes no total)
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const r = await chamarIa({ sistema, mensagens: arrumarTurnos([...memoria, { papel: "usuario", texto: p.mensagem }]), maxTokens: 4096, timeoutMs: 90_000, uso });
      tokens += r.tokensEntrada + r.tokensSaida;
      output = r.texto;
      if (output.trim()) break;
      notas.push("A IA devolveu resposta vazia; tentando de novo.");
    }
    const troca = output.match(/\[\[\s*ROTEIRO\s*:?\s*(sites|encarte)/i);
    const novo = troca ? (troca[1].toLowerCase() as Roteiro) : null;
    if (rodada === 0 && novo && novo !== roteiro) {
      notas.push(`Trocou de roteiro: ${roteiro} → ${novo}.`);
      roteiro = novo;
      continue;
    }
    break;
  }
  if (!output.trim()) return { output: "", roteiro, tokens, notas };
  let revisao: Pensamento["revisao"];

  // Revisor (temperatura baixa): ordem, repetição, coerência, português. Os marcadores ficam os do rascunho.
  const historicoTexto = memoria
    .slice(-16)
    .map((m) => `${m.papel === "usuario" ? "Lead" : "Assistente"}: ${m.texto}`)
    .join("\n");
  try {
    const rev = await chamarIa({
      sistema: REVISOR,
      mensagens: [{ papel: "usuario", texto: `# Histórico da conversa (mais antigo primeiro)\n${historicoTexto || "(sem histórico)"}\n\n# Mensagens novas do lead\n${p.mensagem}\n\n# Rascunho da assistente\n${output.replace(/\[\[[\s\S]*?\]\]/g, "").trim()}` }],
      maxTokens: 2048,
      temperatura: 0.2,
      pensamento: "baixo",
      uso,
    });
    tokens += rev.tokensEntrada + rev.tokensSaida;
    const antes = output;
    const a = aplicarRevisao(output, rev.texto);
    if (a.revisado) {
      notas.push("Revisada antes de enviar.");
      revisao = { antes: antes.replace(/\[\[[\s\S]*?\]\]/g, "").trim(), depois: a.output.replace(/\[\[[\s\S]*?\]\]/g, "").trim() };
    }
    output = a.output;
  } catch (e) {
    notas.push(`Revisor falhou (${e instanceof Error ? e.message : e}); foi o rascunho.`);
  }

  // Lista negra: troca e corta; frase barrada pede UMA reescrita
  const ln = polirComMarcadores(output, vicios);
  output = ln.texto;
  if (ln.restantes.length && ln.semMarcadores) {
    try {
      const rw = await chamarIa({ sistema: REESCRITA(extra), mensagens: [{ papel: "usuario", texto: `# Frases proibidas encontradas\n${ln.restantes.join("\n")}\n\n# Mensagem\n${ln.semMarcadores}` }], maxTokens: 2048, uso });
      tokens += rw.tokensEntrada + rw.tokensSaida;
      const c = conferirReescrita(ln.semMarcadores, rw.texto, vicios);
      output = (c.texto + (ln.marcadores ? "\n\n" + ln.marcadores : "")).trim();
      if (!c.ok) notas.push(`Enviada a versão polida com frase barrada (${ln.restantes.join(" ")}): ${c.motivo}`);
    } catch (e) {
      notas.push(`Reescrita falhou: ${e instanceof Error ? e.message : e}`);
    }
  }
  return { output, roteiro, tokens, notas, revisao };
}
