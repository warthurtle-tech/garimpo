/** Como a situação de uma prévia ou cobrança aparece na tela: o nome em português e a cor do selo. */
export type Situacao = { texto: string; classe: string };

type PreviaCrua = { status: string; aConferir: boolean; expiraEm: Date };

export function situacaoPrevia(p: PreviaCrua, agora = new Date()): Situacao {
  if (p.status === "DESCARTADA") return { texto: "Descartada", classe: "" };
  if (p.aConferir) return { texto: "Para aprovar", classe: "selo-alerta" };
  if (p.expiraEm < agora) return { texto: "Vencida", classe: "selo-erro" };
  if (p.status === "APROVADA") return { texto: "Aprovada", classe: "selo-ok" };
  if (p.status === "ENVIADA") return { texto: "Enviada", classe: "selo-info" };
  return { texto: "Não enviada", classe: "" };
}

type CobrancaCrua = { status: string; expiraEm: Date };

/** Ainda dá para pagar por este link. */
export const cobrancaAberta = (c: CobrancaCrua, agora = new Date()) => (c.status === "ABERTA" || c.status === "PENDENTE") && c.expiraEm > agora;

export function situacaoCobranca(c: CobrancaCrua, agora = new Date()): Situacao {
  if (c.status === "PAGA") return { texto: "Paga", classe: "selo-ok" };
  if (c.status === "CANCELADA") return { texto: "Cancelada", classe: "" };
  if (c.status === "EXPIRADA" || c.expiraEm <= agora) return { texto: "Vencida", classe: "selo-erro" };
  if (c.status === "PENDENTE") return { texto: "Pagamento em análise", classe: "selo-info" };
  return { texto: "Aberta", classe: "" };
}
