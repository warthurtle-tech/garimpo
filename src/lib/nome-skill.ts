const ACENTOS: Record<string, string> = { prospeccao: "prospecção", negociacao: "negociação", objecoes: "objeções", governanca: "governança", operacao: "operação", whatsapp: "WhatsApp", garimpo: "Garimpo" };

/** "03-negociacao-whatsapp" → "Negociação WhatsApp". Com nome escrito por gente, vale o nome. */
export function nomeSkill(slug: string, nome?: string | null) {
  if (nome && nome !== slug && /[\sÀ-ÿA-Z]/.test(nome)) return nome;
  const junto = slug
    .replace(/^\d{1,3}-/, "")
    .split("-")
    .map((p) => ACENTOS[p] ?? p)
    .join(" ")
    .replace(/\b24 7\b/, "24/7");
  return junto.charAt(0).toUpperCase() + junto.slice(1);
}
