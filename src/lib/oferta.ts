/**
 * O que o dono vende. O Garimpo não é só para quem vende site: muda o que conta como
 * lead quente (a chance no mapa) e o que a IA fala na conversa.
 */

export type TipoOferta = "site" | "marketing" | "social" | "sistema" | "produto" | "servico" | "outro";

export type Oferta = {
  tipo: TipoOferta;
  /** O que você vende, nas suas palavras (vai para a IA). */
  descricao: string;
  /** Para quem (vai para a IA). */
  publico: string;
};

export const OFERTA_PADRAO: Oferta = { tipo: "site", descricao: "", publico: "" };

export const TIPOS_OFERTA: { id: TipoOferta; nome: string; exemplo: string; quente: string }[] = [
  { id: "site", nome: "Site e landing page", exemplo: "Site de 1 página com WhatsApp, entregue em 3 dias", quente: "quem não tem site ou só tem Instagram" },
  { id: "marketing", nome: "Marketing digital e tráfego", exemplo: "Gestão de anúncios no Google e Instagram", quente: "quem tem muitas avaliações boas" },
  { id: "social", nome: "Social media e conteúdo", exemplo: "Posts e vídeos curtos todo mês", quente: "quem já usa as redes e é bem avaliado" },
  { id: "sistema", nome: "Sistema, app ou automação", exemplo: "Agenda online, cardápio digital, atendimento automático", quente: "quem tem movimento, com muitas avaliações" },
  { id: "produto", nome: "Produto", exemplo: "Embalagens, insumos, máquinas de cartão", quente: "quem tem movimento e contato direto" },
  { id: "servico", nome: "Serviço", exemplo: "Contabilidade para pequenos negócios", quente: "quem tem contato direto e movimento" },
  { id: "outro", nome: "Outra coisa", exemplo: "Conte o que é, quanto custa e em quanto tempo entrega", quente: "quem tem contato direto e boas avaliações" },
];

/** Quanto o site entra na chance: só quem vende site/presença liga para "não ter site". */
export function pesoDoSite(tipo: TipoOferta): "forte" | "medio" | "neutro" {
  if (tipo === "site") return "forte";
  if (tipo === "social" || tipo === "marketing") return "medio";
  return "neutro";
}

/** Texto que vai para a IA no topo das instruções. */
export function ofertaParaIa(o: Oferta): string {
  const tipo = TIPOS_OFERTA.find((t) => t.id === o.tipo)?.nome ?? "";
  return [`Ramo do que o dono vende: ${tipo}.`, o.descricao && `O que ele vende: ${o.descricao}`, o.publico && `Para quem: ${o.publico}`].filter(Boolean).join("\n");
}
