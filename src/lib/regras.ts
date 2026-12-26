/**
 * Regras puras da conversa: reconhecer resposta automática (menu, ausência,
 * boas-vindas) e pedido explícito (parar / falar com uma pessoa).
 */

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function pareceAutomatica(corpo: string): boolean {
  const t = normalizar(corpo);
  const linkAgenda = /(?:https?:\/\/|www\.)\S*(?:topagenda|booksy|trinks|vagaro|agenda(?:click|pro)?|salao99|avec)\S*/i.test(corpo);
  const horario =
    /\b(?:seg(?:unda)?(?:\s*(?:a|ate|-)\s*sex(?:ta)?)?|sab(?:ado)?|dom(?:ingo)?)\b[^\n]{0,45}\b\d{1,2}(?::\d{2})?\s*(?:h|:|-|as)\s*\d{0,2}/.test(t) &&
    /(?:\n|;|\|).{0,20}\b(?:sab(?:ado)?|dom(?:ingo)?|seg(?:unda)?)\b/.test(t);
  const menu = /(?:^|\n)\s*(?:opcao\s*)?[1-9][.)\-:]?\s+.{2,}(?:\n\s*(?:opcao\s*)?[1-9][.)\-:]?\s+.{2,})+/i.test(t);
  return (
    /\b(mensagem automatica|resposta automatica|atendimento (automatico|virtual)|assistente virtual|seja (muito )?bem-vind[oa]|bem-vind[oa] (ao|a|a nossa|em)|como (posso|podemos) ajudar|agradece (o )?seu contato|obrigad[oa] por (entrar em contato|sua mensagem)|recebemos (sua|a sua) mensagem|sua mensagem (foi )?recebida|responderemos (em breve|assim que possivel)|retornaremos (em breve|assim que possivel)|logo (responderemos|retornaremos)|aguarde (um momento|nosso atendimento)|horario de (atendimento|funcionamento)|fora do horario|digite|escolha uma opcao|menu de opcoes|em breve (um|nosso) atendente|link para agendar|baixe? o app)\b/.test(t) ||
    linkAgenda ||
    horario ||
    menu
  );
}

/** Automática pelo texto, ou pela pressa: a 1ª resposta em menos de 10 s não foi digitada. */
export function respostaAutomatica(e: { texto: string; primeiraResposta: boolean; recebidaEm: Date; nossaUltimaEm: Date | null }): boolean {
  if (pareceAutomatica(e.texto)) return true;
  if (!e.primeiraResposta || !e.nossaUltimaEm) return false;
  const ms = e.recebidaEm.getTime() - e.nossaUltimaEm.getTime();
  return ms >= 0 && ms < 10_000;
}

// Pedidos para não receber mais mensagens, como se escreve no WhatsApp (o texto chega minúsculo e sem acento).
// Cauteloso de propósito: um falso positivo para a conversa com um lead interessado.
const SEM_MIDIA = String.raw`(?!\s+(?:o |os |a |as |mais )?(?:audio|foto|video|pdf|arquivo)s?\b)`;
// "não quero" só é recusa quando a frase acaba ali: "não quero perder, manda o link" segue a conversa
const SOBRA = String.raw`(?:,?\s+(?:mais|nao|isso|disso|nada|agora|contato|obrigad\w*|obg|(?:(?:de|o|um|esse|seu|o seu) )?(?:site|servico)s?))*`;
const FIM = String.raw`(?=[^a-z0-9,?]*$|\s*[.!;\n]|,?\s*(?:obrigad|obg\b|vlw\b|valeu|agradec|ja tenho|ja temos))`;
const PARAR = [
  /^\W*(pare|parar|sair|stop|descadastrar)\W*$/,
  /\b(nao (tenho|temos) interesse|sem interesse|remova meu (numero|contato))\b/,
  new RegExp(String.raw`\bnao quero(?:\s+mais)?(?:\s+(?:saber|receber|contratar|comprar|ser incomodad[oa]))?${SOBRA}${FIM}`),
  /\bnao quero (mais (receber )?|receber (mais )?)(suas? |essas? |nenhuma |as )?(mensage\w*|msgs?|contato)\b(?! de audio)/,
  new RegExp(String.raw`\bnao quero que (?:voces? |vcs? )?me (?:mandem?|enviem?|chamem?|procurem?)\b${SEM_MIDIA}`),
  new RegExp(String.raw`\b(?:para|pare|parem|(?:pode|podem|favor|quero que) parar) de (?:me )?(?:mandar|enviar)\b${SEM_MIDIA}`),
  /\bparar de (me (mandar|enviar)|receber (suas |essas? |as )?(mensage\w*|msgs?))\b/,
  new RegExp(String.raw`\bnao (?:me )?(?:mande|envie)\b${SEM_MIDIA}`),
  /\bnao me (manda|mandem|envia|enviem) (mensage\w*|msgs?|nada|isso)\b/,
  /\bnao (me )?(manda|mandem|envia|enviem) mais( (nada|isso|mensage\w*|msgs?))?( (nao|por favor|pfv?|obrigad[oa]))?\s*([.,!;\n]|$)/,
  /\bnao me ((chama|chame|chamem|procure|procurem) mais|perturbem?|incomodem?)\b/,
  /\b(para|pare|parem) de me (chamar|perturbar|incomodar)\b(?! de\b)/,
  /\b(me (tira|tire|tirem|remove|remova|removam|exclui|exclua|excluam)( por favor)?|sair) (da|dessa|desta|da sua|dessa sua|de sua) (lista|base)\b(?! de\b)/,
  /\bme descadastr\w+/,
  // "tira meu telefone do site" é ajuste da prévia: só vale no fim da frase ou falando da lista
  /\b(tira|tire|tirem|tirar|remove|remover|removam|exclui|exclua|excluam|excluir|apaga|apague|apaguem|apagar) (o )?meu (numero|contato|telefone)(?=\s*([.!\n]|$|d[ae] (sua )?(lista|base|agenda)|dess[ae] (lista|base)|dai\b|por favor|pfv?\b|de voces\b))/,
];

export function pedidoExplicito(corpo: string): "humano" | "parar" | null {
  const t = normalizar(corpo);
  if (/\b(quero|preciso|posso|gostaria de)\b.{0,35}\b(falar|conversar)\b.{0,25}\b(humano|pessoa|atendente)\b|\b(atendimento humano|falar com humano)\b/.test(t)) return "humano";
  if (PARAR.some((r) => r.test(t))) return "parar";
  return null;
}

/** Meia-noite de hoje no fuso escolhido (padrão: São Paulo). */
export function inicioDoDia(agora = new Date(), fuso = process.env.TZ_NEGOCIO || "America/Sao_Paulo"): Date {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: fuso }).format(agora);
  const off = new Intl.DateTimeFormat("en-US", { timeZone: fuso, timeZoneName: "longOffset" }).formatToParts(agora).find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") || "+00:00";
  return new Date(`${dia}T00:00:00${off === "" ? "+00:00" : off}`);
}
