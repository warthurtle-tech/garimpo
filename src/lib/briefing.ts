/**
 * Briefing do site de um lead: os campos, o pré-preenchimento com o que já se
 * sabe (Maps, Instagram, ficha do bot) e a lista de fotos. Sem "server-only":
 * a tela usa os mesmos campos e tipos.
 */

export const CAMPOS_BRIEFING = [
  { id: "servicos", rotulo: "Serviços ou produtos", dica: "Um por linha. Se tiver preço, escreva: só aparece no site o que estiver aqui.", exemplo: "Corte masculino\nBarba com toalha quente\nPigmentação", linhas: 4 },
  { id: "diferenciais", rotulo: "Diferenciais", dica: "O que faz a pessoa escolher este e não o vizinho.", exemplo: "Atende com hora marcada\nEstacionamento na porta", linhas: 3 },
  { id: "publico", rotulo: "Público", dica: "Quem compra dele.", exemplo: "Homens de 20 a 45 anos do bairro", linhas: 2 },
  { id: "estilo", rotulo: "Estilo e cores", dica: "Vazio = a IA segue as cores do logo e do Instagram.", exemplo: "Escuro e elegante, preto com dourado", linhas: 2 },
  { id: "horario", rotulo: "Horário", dica: "Vazio = o site não mostra horário.", exemplo: "Segunda a sexta, 9h às 19h\nSábado, 9h às 14h", linhas: 3 },
  { id: "textos", rotulo: "Textos que o dono quer", dica: "Entram no site do jeito que estiverem aqui.", exemplo: "Desde 1998 cuidando da sua família", linhas: 3 },
  { id: "linksFotos", rotulo: "Links de fotos", dica: "Um link por linha, direto da imagem (termina em .jpg, .png…).", exemplo: "https://…/fachada.jpg", linhas: 2 },
  { id: "observacoes", rotulo: "Observações", dica: "Qualquer pedido para a IA: o que destacar, o que evitar.", exemplo: "Dar destaque ao agendamento pelo WhatsApp", linhas: 3 },
] as const;

export type CampoBriefing = (typeof CAMPOS_BRIEFING)[number]["id"];
export type TextosBriefing = Record<CampoBriefing, string>;
export const BRIEFING_VAZIO = Object.fromEntries(CAMPOS_BRIEFING.map((c) => [c.id, ""])) as TextosBriefing;

export type OrigemFoto = "google" | "instagram" | "link" | "envio";
export type Foto = {
  arquivo: string;
  tipo: "logo" | "foto";
  origem: OrigemFoto;
  /** Quem tirou (o Google exige mostrar). */
  credito?: string | null;
  /** De onde veio: evita baixar duas vezes o mesmo link. */
  fonte?: string | null;
  largura: number;
  altura: number;
};
export const NOME_ORIGEM: Record<OrigemFoto, string> = { google: "Google", instagram: "Instagram", link: "Link", envio: "Enviada" };

export type StatusSite = "" | "na_fila" | "gerando" | "pronto" | "erro";

export function lerFotos(json: string | null | undefined): Foto[] {
  try {
    const l = JSON.parse(json || "[]") as Foto[];
    return Array.isArray(l) ? l.filter((f) => f && typeof f.arquivo === "string") : [];
  } catch {
    return [];
  }
}

/** "@perfil", "instagram.com/perfil" ou o próprio site quando é só o Instagram → "perfil". Site sem https:// não é perfil. */
export function usuarioInstagram(instagram: string | null | undefined, site?: string | null): string | null {
  const doLink = (t: string) => {
    const u = t.match(/instagram\.com\/([A-Za-z0-9._]{1,30})/i)?.[1];
    return u && !/^(p|reel|reels|explore|stories|accounts|tv|share)$/i.test(u) ? u : null;
  };
  const texto = (instagram ?? "").trim();
  const solto = texto.replace(/^@/, "");
  const perfil = doLink(texto) ?? (/^[A-Za-z0-9._]{2,30}$/.test(solto) && !/instagram\.com/i.test(solto) ? solto : null) ?? doLink(site ?? "");
  return perfil?.toLowerCase() ?? null;
}

export type LeadParaBriefing = {
  placeId?: string | null;
  categoria?: string | null;
  cidade?: string | null;
  nota?: number | null;
  avaliacoes?: number | null;
  horario?: string | null;
  /** Ficha que o bot montou conversando (JSON), quando o lead já falou com ele. */
  fichaBot?: string | null;
};

/** O que dá para preencher sozinho. Só fatos que vieram de algum lugar: nada inventado. */
export function sugestaoBriefing(n: LeadParaBriefing): TextosBriefing {
  let ficha: Record<string, unknown> = {};
  try {
    ficha = JSON.parse(n.fichaBot || "{}");
  } catch {
    /* ficha ilegível: segue sem ela */
  }
  const daFicha = (k: string) => String(ficha[k] ?? "").trim();
  // O OpenStreetMap manda a etiqueta crua em inglês ("barber"): não serve de texto.
  const categoria = n.placeId?.startsWith("osm:") ? "" : (n.categoria?.trim() ?? "");
  const google = [categoria, n.nota ? `nota ${n.nota.toLocaleString("pt-BR")}${n.avaliacoes ? ` em ${n.avaliacoes} avaliações` : ""}` : null].filter(Boolean).join(", ");
  return {
    ...BRIEFING_VAZIO,
    servicos: categoria || daFicha("segmento"),
    horario: n.horario?.trim() ?? "",
    observacoes: [google && `No Google: ${google}.`, daFicha("precisa") && `Pediu ao bot: ${daFicha("precisa")}`, daFicha("briefing") && `Briefing do WhatsApp: ${daFicha("briefing")}`].filter(Boolean).join("\n"),
  };
}

/** Links de foto do briefing, um por linha (ou separados por espaço/vírgula). */
export const listaDeLinks = (t: string) => [...new Set(t.split(/[\s,]+/).filter((x) => /^https?:\/\/\S+$/i.test(x)))].slice(0, 12);

/** "segunda-feira: 09:00 – 18:00" em 7 linhas → dias iguais juntos: "Segunda a sexta: 9h às 18h". */
export function resumirHorario(dias: string[] | null | undefined): string | null {
  if (!dias?.length) return null;
  const pares = dias.map((d) => {
    const i = d.indexOf(":");
    const dia = d.slice(0, i).trim().replace(/-feira$/i, "");
    const horas = d
      .slice(i + 1)
      .trim()
      .replace(/\b0?(\d{1,2}):00\b/g, "$1h")
      .replace(/\b0?(\d{1,2}):(\d{2})\b/g, "$1h$2")
      .replace(/\s*[–—-]\s*/g, " às ")
      .replace(/,\s*/g, " e ");
    return { dia: dia.charAt(0).toUpperCase() + dia.slice(1), horas: i < 0 ? "" : horas.charAt(0).toUpperCase() + horas.slice(1) };
  });
  const grupos: { de: string; ate: string; horas: string }[] = [];
  for (const p of pares) {
    const g = grupos.at(-1);
    if (g && g.horas === p.horas) g.ate = p.dia;
    else grupos.push({ de: p.dia, ate: p.dia, horas: p.horas });
  }
  return grupos.map((g) => `${g.de === g.ate ? g.de : `${g.de} a ${g.ate.toLowerCase()}`}: ${g.horas}`).join("\n");
}
