/** Como a situação de uma prévia ou cobrança aparece na tela: o nome em português e a cor do selo. */
export type Situacao = { texto: string; tom: "secondary" | "info" | "success" | "warning" | "destructive" };

type PreviaCrua = { status: string; aConferir: boolean; expiraEm: Date };

export function situacaoPrevia(p: PreviaCrua, agora = new Date()): Situacao {
  if (p.status === "DESCARTADA") return { texto: "Descartada", tom: "secondary" };
  if (p.aConferir) return { texto: "Para aprovar", tom: "warning" };
  if (p.expiraEm < agora) return { texto: "Vencida", tom: "destructive" };
  if (p.status === "APROVADA") return { texto: "Aprovada", tom: "success" };
  if (p.status === "ENVIADA") return { texto: "Enviada", tom: "info" };
  return { texto: "Não enviada", tom: "secondary" };
}

type CobrancaCrua = { status: string; expiraEm: Date };

/** Ainda dá para pagar por este link. */
export const cobrancaAberta = (c: CobrancaCrua, agora = new Date()) => (c.status === "ABERTA" || c.status === "PENDENTE") && c.expiraEm > agora;

export function situacaoCobranca(c: CobrancaCrua, agora = new Date()): Situacao {
  if (c.status === "PAGA") return { texto: "Paga", tom: "success" };
  if (c.status === "CANCELADA") return { texto: "Cancelada", tom: "secondary" };
  if (c.status === "EXPIRADA" || c.expiraEm <= agora) return { texto: "Vencida", tom: "destructive" };
  if (c.status === "PENDENTE") return { texto: "Em análise", tom: "info" };
  return { texto: "Aberta", tom: "secondary" };
}
