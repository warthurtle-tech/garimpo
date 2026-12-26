/**
 * Regras de texto do bot, portadas sem mudança de comportamento dos nós de código
 * do n8n (Juntar mensagens, Conferir lista negra, Aplicar revisão, Separar balões,
 * Ler marcadores, Mensagem repetida?). Funções puras: sem banco e sem rede.
 */

// ------------------------------------------------------------------ lista negra

export type Vicio = { padrao: RegExp; acao: "troca" | "corta" | "barra"; por?: string; motivo: string };

const re = (s: string) => new RegExp(s, "giu");

export const VICIOS_BASE: Vicio[] = [
  { padrao: re("\\s*[—–]\\s*"), acao: "troca", por: ", ", motivo: "Travessão longo denuncia texto de IA." },
  { padrao: re("\\balavancar\\b"), acao: "troca", por: "fazer crescer", motivo: "Jargão." },
  { padrao: re("\\bpotencializar\\b"), acao: "troca", por: "fazer crescer", motivo: "Jargão." },
  { padrao: re("\\bpresença digital\\b"), acao: "troca", por: "presença no Google", motivo: "Clichê de agência; diga onde." },
  { padrao: re("\\bespero que (?:voc[eê] )?(?:esteja|estejam|esteja tudo) bem\\b"), acao: "corta", motivo: "Abertura de robô; ninguém fala assim no WhatsApp." },
  { padrao: re("\\bespero que (?:essa|esta) mensagem (?:te |o |a )?encontre bem\\b"), acao: "corta", motivo: "Tradução de e-mail gringo." },
  { padrao: re("\\bvenho por meio dest[ae]\\b"), acao: "barra", motivo: "Formal demais para mensagem fria." },
  { padrao: re("\\bsolu[cç](?:[aã]o|[oõ]es) inovadora"), acao: "barra", motivo: "Vazio; diga o que faz." },
  { padrao: re("\\b(?:no mundo atual|nos dias de hoje|no cen[aá]rio atual|na era digital)\\b"), acao: "barra", motivo: "Clichê de texto gerado." },
  { padrao: re("\\bimperd[ií]vel\\b"), acao: "barra", motivo: "Cara de spam." },
  { padrao: re("\\boportunidade [uú]nica\\b"), acao: "barra", motivo: "Cara de spam." },
  { padrao: re("\\bparceria de sucesso\\b"), acao: "barra", motivo: "Clichê." },
  { padrao: re("\\bpr[oó]ximo n[ií]vel\\b"), acao: "barra", motivo: "Clichê de texto gerado." },
  { padrao: re("\\b(?:dobr|tripl|multiplic)\\w* (?:as |suas |seu |o )?(?:vendas|clientes|faturamento)"), acao: "barra", motivo: "Promessa com número que você não controla." },
  { padrao: re("\\bgr[aá]tis\\b[\\s\\S]*\\bgr[aá]tis\\b"), acao: "barra", motivo: '"Grátis" repetido cai no filtro de spam.' },
];

export const REGRA_LISTA_NEGRA =
  'Não use: travessão (—), "espero que esteja bem", "venho por meio desta", "alavancar", "potencializar", "presença digital", "solução inovadora", "nos dias de hoje", "imperdível", "oportunidade única", "próximo nível", nem promessa com número ("dobre suas vendas"). Escreva como uma pessoa digitando no celular.';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Itens da Lista negra do painel viram vícios: com substituição = troca; sem = barra (pede reescrita). */
export type ItemLista = { termo: string; tipo: string; substituicao: string | null };
export function viciosDaLista(itens: ItemLista[]): Vicio[] {
  const out: Vicio[] = [];
  for (const i of itens) {
    if (i.tipo === "REGRA") continue;
    let padrao: RegExp;
    try {
      padrao = i.tipo === "REGEX" ? new RegExp(i.termo, "giu") : re("(?<![\\p{L}\\p{N}])" + esc(i.termo.trim()).replace(/\s+/g, "\\s+") + "(?![\\p{L}\\p{N}])");
    } catch {
      continue;
    }
    if (i.substituicao !== null && i.tipo !== "REGEX") out.push({ padrao, acao: "troca", por: i.substituicao, motivo: `Palavra trocada pela lista negra: "${i.termo}".` });
    else out.push({ padrao, acao: "barra", motivo: `Proibido pela lista negra: "${i.termo}".` });
  }
  return out;
}

/** Linha do prompt com as palavras da lista negra do painel ("Também não use: ..."). */
export function regraDaLista(itens: ItemLista[]) {
  const termos = itens.filter((i) => i.tipo === "PALAVRA" || i.tipo === "FRASE").map((i) => i.termo.trim()).filter(Boolean);
  return termos.length ? ` Também não use: ${termos.join(", ")}.` : "";
}

const frases = (t: string) => t.match(/[^.!?\n]+[.!?]*\s*|\n+/g) || [t];

/** Conserta o que dá (troca, corta) e diz o que sobrou (barra). Nunca inventa texto novo. */
export function polir(original: string, vicios: Vicio[]) {
  let texto = String(original ?? "");
  const trocas: string[] = [];
  const restantes: string[] = [];
  for (const v of vicios) {
    v.padrao.lastIndex = 0;
    const casa = v.padrao.test(texto);
    v.padrao.lastIndex = 0;
    const casaSemAcento = v.padrao.test(semAcento(texto));
    v.padrao.lastIndex = 0;
    if (!casa && !casaSemAcento) continue;
    if (v.acao === "troca") {
      texto = texto.replace(v.padrao, v.por ?? "");
      trocas.push(v.motivo);
    } else if (v.acao === "corta") {
      const antes = texto;
      const um = new RegExp(v.padrao.source, "iu");
      texto = frases(texto)
        .map((f) => {
          if (!um.test(f)) return f;
          const resto = f.replace(new RegExp(",?[ \\t]*" + v.padrao.source + "[ \\t]*,?", "giu"), ", ");
          return resto.replace(/[^\p{L}]/gu, "").length < 8 ? (f.match(/\s+$/) || [""])[0] : resto;
        })
        .join("");
      if (texto !== antes) trocas.push(v.motivo);
    } else restantes.push(v.motivo);
  }
  texto = texto
    .replace(/[ \t]+([,.!?])/g, "$1")
    .replace(/,\s*,/g, ",")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/,[ \t]*$/gm, "")
    .replace(/^[ \t]*,[ \t]*/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { texto, trocas, restantes };
}

const MARCADOR = /\[\[[\s\S]*?\]\]/g;

/** Igual ao polir, mas deixa os marcadores [[...]] intactos (eles não vão para o lead). */
export function polirComMarcadores(original: string, vicios: Vicio[]) {
  const bruto = String(original ?? "");
  const marcadores = (bruto.match(MARCADOR) || []).join("\n");
  const p = polir(bruto.replace(MARCADOR, "").trim(), vicios);
  return { ...p, semMarcadores: p.texto, marcadores, texto: (p.texto + (marcadores ? "\n\n" + marcadores : "")).trim() };
}

/** A reescrita só vale se veio, não vazou explicação, não encolheu demais e não sobrou vício barrado. */
export function conferirReescrita(original: string, reescrita: string, vicios: Vicio[]) {
  const r = polir(String(reescrita || "").replace(MARCADOR, "").trim(), vicios);
  let motivo = "";
  if (!r.texto) motivo = "a IA não devolveu a reescrita";
  else if (/^\s*(reescri|revis|rascunho|aqui est|segue a|vers[ãa]o|mensagem reescrita|nota|obs)/im.test(r.texto)) motivo = "a reescrita veio com explicação";
  else if (r.texto.length < String(original).length * 0.4) motivo = "a reescrita encolheu demais";
  else if (r.restantes.length) motivo = "a reescrita ainda tem: " + r.restantes.join(" ");
  return motivo ? { ok: false, texto: original, motivo, trocas: [] as string[] } : { ok: true, texto: r.texto, motivo: "", trocas: r.trocas };
}

// ------------------------------------------------------------------ quem é o contato

/** Primeiro nome só se parecer nome de gente (sem emoji, número ou cara de empresa). */
export function primeiroNome(nome: string | null | undefined) {
  const tratamento = /^(seu|sr|sra|srta|dona|dr|dra|doutor|doutora|prof|profa|professor|professora)\.?$/i;
  const partes = String(nome || "").trim().split(/\s+/);
  const primeiro = (tratamento.test(partes[0] || "") ? partes[1] : partes[0]) || "";
  const empresa =
    /(?<!\p{L})(odonto\p{L}*|cl[íi]nica|consult[óo]rio|escrit[óo]rio|advocacia|advogad\p{L}*|arquitetura|est[ée]tica|studio|est[úu]dio|loja|ltda|me|eireli|grupo|instituto|centro|sal[ãa]o|barbearia|pet|imobili[áa]ria|im[óo]veis|contabilidade|cont[áa]bil|nutri\p{L}*|fisio\p{L}*|psicologia|sa[úu]de|m[ée]dic\p{L}*|odontol[óo]gic\p{L}*|dental|care|med|restaurante|pizzaria|academia|farm[áa]cia|lab\p{L}*|engenharia|marketing|ag[êe]ncia|oficial|atendimento|recep[çc][ãa]o|moda|modas|store|boutique|cal[çc]ados|acess[óo]rios|cosm[ée]ticos|presentes|decora[çc][ãa]o|ateli[êe]|oficina|auto\p{L}*|pe[çc]as|ve[íi]culos|imports?|shop|outlet|confec[çc]\p{L}*)(?!\p{L})/iu;
  const sigla = /^[A-Z]{2,4}$/.test(partes[0] || "") || /^[A-Za-z]{2}$/.test(primeiro);
  const pessoaComProfissao = partes.length >= 3 && empresa.test(partes[partes.length - 1]) && !empresa.test(partes.slice(0, -1).join(" "));
  const pareceNome =
    /^[A-Za-zÀ-ÿ]{2,20}$/.test(primeiro) && !sigla && (pessoaComProfissao || !empresa.test(String(nome || ""))) && !/^(loja|studio|estudio|clinica|clínica|escritorio|escritório|adv|dr|dra)$/i.test(primeiro);
  const titulo = /^(dr|doutor)\.?$/i.test(partes[0] || "") ? "Dr. " : /^(dra|doutora)\.?$/i.test(partes[0] || "") ? "Dra. " : "";
  return pareceNome ? titulo + primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : "";
}

// ------------------------------------------------------------------ resposta automática do outro lado

const AUTO =
  /agradece (o |seu |pelo |a sua |sua )?(contato|mensagem)|responderemos (assim que|em breve|o mais|logo)|retornaremos (assim que|em breve|o mais|logo)|em breve (retornaremos|responderemos|entraremos)|mensagem autom[áa]tica|resposta autom[áa]tica|(estamos|no momento estamos) (fora do hor[áa]rio|ausentes|indispon[íi]veis)|nosso hor[áa]rio de atendimento [ée]|recebemos sua mensagem|obrigad[oa] pelo (seu )?contato com|n[ãa]o conseguimos atender (a sua|sua) liga[çc][ãa]o/i;
const AUTO2 =
  /seja bem[- ]?vind[oa]|bem[- ]?vind[oa]\(?a?\)? (a|ao|à)\b|no momento (estamos|nos encontramos|todos os atendentes est[ãa]o) em atendimento|aguarde (um|uns|s[óo] um) (instante|instantinho|momento|minutinho)|assistente virtual|atendente virtual|atendimento autom[áa]tico|(sou|me chamo) (a|o) [A-ZÀ-Ú][\p{L}]+,? (a |o |sua |seu )?(assistente|atendente)|digite (o n[úu]mero|a op[çc][ãa]o|uma op[çc][ãa]o|\d)|escolha uma (das )?op[çc]|selecione uma op[çc]|(estamos|estou) ausente|em breve (um|uma) (de nossos|das nossas|atendente)|(logo|j[áa]) (iremos|vamos) (te )?atender|sua mensagem foi recebida|responderei (assim que|em breve|o mais|logo)|retornarei (assim que|em breve|o mais|logo)|em hor[áa]rio comercial/iu;
const menu = (s: string) => (s.match(/(^|\n)\s*(\d{1,2}\s*[-–).:]|[0-9]️?⃣)/g) || []).length >= 2;
export const ehAutomatica = (s: string) => (AUTO.test(s) || AUTO2.test(s) || menu(s)) && s.length < 1500;

/** Junta as mensagens em sequência. Cada uma é julgada sozinha: a automática sai e a humana que veio junto fica. */
export function juntarMensagens(buf: string[]) {
  const mensagem = buf.join("\n");
  const humanas = buf.map((s) => String(s || "")).filter((s) => s.trim() && !ehAutomatica(s));
  const automatica = humanas.length === 0 && ehAutomatica(mensagem);
  return { mensagem: automatica || !humanas.length ? mensagem : humanas.join("\n"), automatica };
}

/** Texto pronto repetido (robô do outro lado): a mesma mensagem longa já veio 2 vezes ou mais. */
export function mensagemRepetida(msgNova: string, falasAnteriores: string[]) {
  const palavras = (s: string) =>
    new Set(
      String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2),
    );
  const nova = palavras(msgNova);
  const iguais = falasAnteriores.filter((f) => {
    const a = palavras(f);
    if (nova.size < 6 || a.size < 6 || /^\s*\[/.test(msgNova)) return false;
    let comum = 0;
    for (const w of nova) if (a.has(w)) comum++;
    return comum / Math.min(nova.size, a.size) >= 0.7;
  });
  return iguais.length >= 2;
}

/** Roteiro pelo assunto (mercado/encarte ou sites). "Mercado Pago/Livre" não conta. */
export const ROTEIRO_ENCARTE = /(encarte|supermercad|minimercad|hipermercad|atacad|açougue|acougue|hortifr|mercearia|(?<!\p{L})mercado(?!\p{L})(?!\s+(pago|livre)))/iu;

// ------------------------------------------------------------------ revisão

export function aplicarRevisao(rascunho: string, revisao: string) {
  const marcadores = (rascunho.match(MARCADOR) || []).join("\n");
  const textoRascunho = rascunho.replace(MARCADOR, "").trim();
  const revisado = String(revisao || "").replace(MARCADOR, "").trim();
  const suspeita =
    !revisado ||
    /^\s*(revis|rascunho|aqui est|segue a|vers[ãa]o|corre[çc]|nota|obs|o rascunho|a resposta)/im.test(revisado) ||
    (textoRascunho.length > 200 && revisado.length < textoRascunho.length * 0.25);
  const texto = suspeita ? textoRascunho : revisado;
  return { output: (texto + (marcadores ? "\n\n" + marcadores : "")).trim(), revisado: !suspeita && texto !== textoRascunho };
}

// ------------------------------------------------------------------ saída do modelo

const VAZAMENTO =
  /^\s*(\*\*|#{1,4}\s|\[Ferramenta|Nota\b|Note\b|Obs\b|Observa[çc][ãa]o|Uma observa|Corre[çc][ãa]o|Uma corre|An[áa]lise|Conclus[ãa]o|Preciso considerar|Ok, adiante|\(corrigindo|A mensagem acima|Mensagem corrigida|Vers[ãa]o corrigida|Wait\b|Let me\b|Hmm|Actually\b|Okay\b|Fine\b|I (wrote|said|should|need|think|will)\b|Should I\b|The (user|client|message|lead)\b)/i;
const ingles = (l: string) => (l.toLowerCase().match(/\b(the|i|she|he|should|wrote|said|which|first|fine|message|acknowledge|reply|it's|that|this|is|was|with|so)\b/g) || []).length >= 3;
const ehMarcador = (l: string) => /^\s*\[\[[\s\S]*\]\s*\]\s*$/.test(l);

/** Corta anotação interna vazada e repetição depois do [[LEAD]]; os marcadores válidos ficam. */
export function limparSaida(t: string) {
  const linhas = String(t || "").split("\n");
  const iVaz = linhas.findIndex((l) => !ehMarcador(l) && (VAZAMENTO.test(l) || ingles(l)));
  const iLead = linhas.findIndex((l) => /^\s*\[\[\s*LEAD\b/i.test(l));
  const corte = Math.min(iVaz < 0 ? Infinity : iVaz, iLead < 0 ? Infinity : iLead + 1);
  if (corte === Infinity) return linhas.join("\n");
  const resto = linhas.slice(corte);
  const iVazResto = resto.findIndex((l) => !ehMarcador(l) && (VAZAMENTO.test(l) || ingles(l)));
  const validos = (iVazResto < 0 ? resto : resto.slice(0, iVazResto))
    .filter(ehMarcador)
    .filter((l) => !/^\s*\[\[\s*LEAD\b/i.test(l) || !linhas.slice(0, corte).some((x) => /\[\[\s*LEAD\b/i.test(x)));
  const leadDepois = linhas
    .slice(0, corte)
    .concat(validos)
    .some((l) => /\[\[\s*LEAD\b/i.test(l))
    ? []
    : resto.filter((l) => /^\s*\[\[\s*LEAD\b[\s\S]*\]\s*\]\s*$/i.test(l)).slice(0, 1);
  return linhas.slice(0, corte).concat(validos, leadDepois).join("\n");
}

export type Cobranca = { ok: true; link: string } | { ok: false; erro: string } | null;

export type Marcadores = {
  chamar: boolean;
  motivo: string;
  leads: string[];
  encerrar: boolean;
  ignorar: boolean;
  vazio: boolean;
  cobrar: { titulo: string; valor: number | null; pedido: string } | null;
  roteiro: "sites" | "encarte" | null;
};

/** Lê [[CHAMAR_DONO]], [[LEAD]], [[COBRAR]], [[ENCERRAR]], [[IGNORAR]] e [[ROTEIRO]] da resposta. */
/** Extrai preços como R$ 997, R$ 2.997 e R$ 1.234,50 e devolve os valores em centavos. */
export function precosDoTexto(texto: string): Set<number> {
  const s = new Set<number>();
  for (const m of texto.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?/g)) s.add(Number(m[1].replace(/\./g, "")) * 100 + Number(m[2] ?? 0));
  return s;
}

export function lerMarcadores(output: string, cobranca: Cobranca = null): Marcadores {
  const out = limparSaida(output);
  const m = out.match(/\[\[\s*CHAMAR_DONO\s*:?\s*([\s\S]*?)\]\]/i);
  const leads = [...out.matchAll(/\[\[\s*LEAD\s*:?\s*([\s\S]*?)\]\s*\]/gi)].map((x) => x[1].trim());
  const encerrar = /\[\[\s*ENCERRAR/i.test(out);
  const ignorar = /\[\[\s*IGNORAR/i.test(out);
  const c = out.match(/\[\[\s*COBRAR\s*:?\s*([^|\]]*)\|([^|\]]*)/i);
  const pedido = (out.match(/\[\[\s*COBRAR\s*:?\s*([\s\S]*?)\]\]/i) || [null, ""])[1]!.trim();
  const cobrar = /\[\[\s*COBRAR/i.test(out)
    ? (() => {
        const v = parseFloat(String(c?.[2] || "").replace(/[^\d,]/g, "").replace(",", "."));
        return { titulo: String(c?.[1] || "Serviço").trim(), valor: Number.isFinite(v) ? Math.round(v * 100) : null, pedido };
      })()
    : null;
  const falhaCobranca = !!cobrar && !!cobranca && !cobranca.ok;
  const r = out.match(/\[\[\s*ROTEIRO\s*:?\s*(sites|encarte)/i);
  const vazio = !cobrar && !out.replace(/\[\[[\s\S]*?\]\s*\]/g, "").trim() && !ignorar && !encerrar && !m;
  return {
    chamar: !!m || vazio || falhaCobranca,
    motivo: falhaCobranca
      ? `Não consegui gerar o link de pagamento (${pedido}). Mande o link você. Erro: ${(cobranca && !cobranca.ok && cobranca.erro) || "sem resposta do checkout"}`
      : m
        ? m[1].trim() || "sem motivo informado"
        : vazio
          ? "A IA ficou sem resposta (falha do modelo), responda você"
          : "",
    leads,
    encerrar,
    ignorar,
    vazio,
    cobrar,
    roteiro: r ? (r[1].toLowerCase() as "sites" | "encarte") : null,
  };
}

// ------------------------------------------------------------------ balões

const LINK = /https?:\/\/[^\s)\]]+/g;
const chaveLink = (u: string) => u.replace(/[/.,;:!?]+$/, "").replace(/^https?:\/\/(www\.)?/i, "").toLowerCase();
function distancia(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Links, domínios, e-mails e @perfis: o estilo não mexe neles. */
const INTOCAVEL = /(?:https?:\/\/|www\.|@|[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:com|br|dev|app|net|org|site|io)\b)(?:[^\s)\]]*[^\s)\].,;:!?])?/giu;

// \b não serve: para ele "ç" e "í" são fim de palavra, e "praça" virava "paraça"
const palavra = (p: string, flags = "giu") => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${p})(?![\\p{L}\\p{N}_])`, flags);

/** Estilo combinado: "você" (nunca "tu"), português correto, sem emoji, sem exclamação e sem ponto final. */
export const estilo = (b: string) => {
  const guardados: string[] = [];
  return b
    .replace(INTOCAVEL, (m) => `\u0000${guardados.push(m) - 1}\u0000`)
    .replace(palavra("tu"), "você")
    .replace(palavra("teu"), "seu")
    .replace(palavra("teus"), "seus")
    .replace(palavra("tua"), "sua")
    .replace(palavra("tuas"), "suas")
    .replace(palavra("contigo"), "com você")
    .replace(palavra("([Pp])ra", "gu"), "$1ara")
    .replace(palavra("([Pp])ras", "gu"), "$1ara as")
    .replace(palavra("([Pp])ros", "gu"), "$1ara os")
    .replace(palavra("pro", "gu"), "para o")
    // "Pro" com maiúscula no meio da frase é nome de plano: só abre no começo
    .replace(/(?<=(?:^|[.!?])[ \t]*)Pro(?![\p{L}\p{N}_])/gmu, "Para o")
    .replace(/(?<!\p{L})tô(?!\p{L})/gu, "estou")
    .replace(/(?<!\p{L})Tô(?!\p{L})/gu, "Estou")
    .replace(/\ba gente é especializad[oa]s?\b/gi, "somos uma empresa especializada")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .replace(/!+[ \t]+(?=\S)/g, "\n")
    .replace(/\?[ \t]+(?=\S)/g, "?\n")
    .replace(/!+/g, "")
    .split("\n")
    .map((l) =>
      l
        .replace(/(?<!\b(?:Dr|Dra|Sr|Sra|Srta|Prof|Profa|Av|Nº|n|etc))\.(\s+)(?=\S)/gi, "\n")
        .replace(/\.+\s*$/, "")
        .replace(/[ \t]+$/, ""),
    )
    .join("\n")
    .replace(/\n{2,}/g, "\n")
    .trim()
    .replace(/\u0000(\d+)\u0000/g, (_, i) => guardados[Number(i)]);
};

export type EntradaBaloes = {
  output: string;
  cobranca: Cobranca;
  /** Prompt do roteiro ativo (os links dele são os permitidos). */
  prompt: string;
  /** Ficha do lead (pode trazer o link da prévia: vale e não conta como já enviado). */
  ficha: string;
  /** Tudo que o bot já mandou nesta conversa (para não repetir link). */
  enviados: string;
  /** Mensagens novas do lead (link que ele mandou pode voltar). */
  mensagemLead: string;
};

/** Remove os marcadores e divide a resposta em balões, como alguém digitando no celular. */
export function separarBaloes(e: EntradaBaloes): string[] {
  let texto = limparSaida(e.output);
  let chamar = false;
  texto = texto.replace(/\[\[\s*CHAMAR_DONO[\s\S]*?\]\s*\]/gi, () => {
    chamar = true;
    return "";
  });
  texto = texto.replace(/\[\[\s*LEAD[\s\S]*?\]\s*\]/gi, "");
  texto = texto.replace(/\[\[\s*ENCERRAR[\s\S]*?\]\]/gi, "");
  const ignorar = /\[\[\s*IGNORAR/i.test(texto);
  texto = texto.replace(/\[\[\s*IGNORAR[\s\S]*?\]\s*\]/gi, "");
  let cobrarMarcado = false;
  texto = texto.replace(/\[\[\s*COBRAR[\s\S]*?\]\]/gi, () => {
    cobrarMarcado = true;
    return "";
  });
  texto = texto.replace(/\[\[[\s\S]*?\]\s*\]|``/g, "");

  const pedacos = texto
    .split(/^\s*---\s*$/m)
    .flatMap((b) => b.split(/\n\s*\n/))
    .map(estilo)
    .filter(Boolean);
  const unicos = pedacos.filter((b, i) => pedacos.indexOf(b) === i);
  let baloes = unicos.length > 5 ? [...unicos.slice(0, 4), unicos.slice(4).join("\n")] : unicos;
  // Pergunta no último balão
  const iPerg = baloes.findIndex((b, i) => i > 0 && /\?\s*$/.test(b));
  if (iPerg > 0 && iPerg < baloes.length - 1 && !/\?\s*$/.test(baloes[baloes.length - 1])) baloes.push(baloes.splice(iPerg, 1)[0]);
  // Saudação sempre primeiro
  const iSaud = baloes.findIndex((b) => /^oi\b[^\n]{0,40}(bom dia|boa tarde|boa noite)/i.test(b));
  if (iSaud > 0) baloes.unshift(baloes.splice(iSaud, 1)[0]);
  // Link de pagamento: o modelo nunca digita link de pagamento
  const cb = e.cobranca;
  if (cobrarMarcado) {
    baloes = baloes.filter((b) => !/\?\s*$/.test(b)).slice(0, 1);
    if (cb && cb.ok) {
      baloes.push("É só abrir o link e escolher Pix ou cartão");
      baloes.push(cb.link);
      baloes.push("Assim que pagar, me avisa por aqui?");
    } else baloes.push("Vou te mandar o link de pagamento em instantes");
  }
  if (ignorar) baloes = [];
  if (!baloes.length && chamar && !ignorar) baloes = ["Vou ver isso direitinho e já te retorno"];

  // Link digitado errado: só saem links do prompt, da ficha, da cobrança ou da mensagem do lead
  const permitidos = [
    ...new Set(
      [...(e.prompt.match(LINK) || []), ...(e.ficha.match(LINK) || []), ...(cb && cb.ok ? [cb.link] : []), ...(e.mensagemLead.match(LINK) || [])].map((u) => u.replace(/[.,;:!?)]+$/, "")),
    ),
  ];
  const corrigirLink = (u: string) => {
    const k = chaveLink(u);
    if (permitidos.some((p) => chaveLink(p) === k)) return u;
    const perto = permitidos.map((p) => ({ p, d: distancia(k, chaveLink(p)) })).sort((a, b) => a.d - b.d)[0];
    return perto && perto.d <= Math.max(2, Math.floor(k.length * 0.15)) ? perto.p : "";
  };
  baloes = baloes
    .map((b) =>
      b
        .split("\n")
        .map((l) => l.replace(LINK, corrigirLink).replace(/[ \t]+$/, ""))
        .filter((l) => l.trim())
        .join("\n"),
    )
    .filter(Boolean);

  // Link que já foi enviado não sai de novo (nem a frase que apresenta o link)
  const velhas = new Set((e.enviados.match(LINK) || []).map(chaveLink));
  const apresentaLink = /projeto nosso|trabalho nosso|projeto meu|trabalho meu|exemplo|portf[óo]lio|d[áa] uma olhada|veja (como|o site)|olha (como|o site)/i;
  baloes = baloes
    .map((b) => {
      const out: string[] = [];
      for (const l of b.split("\n")) {
        const us = l.match(LINK) || [];
        if (us.length && us.every((u) => velhas.has(chaveLink(u)))) {
          if (out.length && apresentaLink.test(out[out.length - 1])) out.pop();
          const resto = l.replace(LINK, "").replace(/[:\-–\s]+$/, "").trim();
          if (resto && !apresentaLink.test(resto)) out.push(resto);
          continue;
        }
        out.push(l);
      }
      return out.join("\n").trim();
    })
    .filter(Boolean);

  // Sem exclamação; cada frase vira um balão, sempre (ninguém manda um bloco de várias frases no WhatsApp)
  baloes = baloes.map((b) => b.replace(/\?!+/g, "?").replace(/!+/g, "").replace(/[ \t]+\n/g, "\n").trim()).filter(Boolean);
  return baloes.flatMap((b) =>
    b
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
  );
}

/** Última conferência de cada balão: troca e corta (barra só registra). Balão vazio sai. */
export function passarListaNegra(baloes: string[], vicios: Vicio[]) {
  const itens = baloes.map((b) => polir(b, vicios).texto);
  const cheios = itens.filter(Boolean);
  return cheios.length ? cheios : baloes;
}

/** Tempo de "digitando" proporcional ao tamanho, com variação, como uma pessoa. */
export const tempoDigitando = (texto: string) => Math.round(Math.min(8000, Math.max(1200, texto.length * 40 + Math.random() * 1000)));

/** Ficha do lead para a assistente (o contato não vê). */
export function montarFicha(n: {
  nome: string;
  categoria?: string | null;
  cidade?: string | null;
  site?: string | null;
  instagram?: string | null;
  nota?: number | null;
  avaliacoes?: number | null;
  observacoes?: string | null;
  previa?: string | null;
}) {
  const site = String(n.site || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
  const partes = [
    `Negócio: ${n.nome}${n.categoria ? ` (${n.categoria})` : ""}`,
    n.categoria && `Segmento: ${n.categoria}`,
    n.cidade && `Cidade: ${n.cidade}`,
    `Site próprio: ${site ? `tem (${site})` : "não tem"}`,
    n.instagram && `Instagram: ${n.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "@").replace(/\/$/, "")}`,
    n.nota && `Google: nota ${n.nota}${n.avaliacoes ? ` (${n.avaliacoes} avaliações)` : ""}`,
    n.previa && `Observação: prévia pronta em ${n.previa}`,
    n.observacoes && `Observação: ${n.observacoes.replace(/\s+/g, " ").slice(0, 600)}`,
  ].filter(Boolean);
  return `[Ficha do lead, anotação interna da planilha (o contato não vê): ${partes.join(" · ")}]`;
}
