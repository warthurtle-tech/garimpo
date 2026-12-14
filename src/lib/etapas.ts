/** Colunas da esteira, na ordem. Compartilhado entre servidor e tela. */
export const ETAPAS = [
  { id: "ENCONTRADO", nome: "Encontrado", dica: "Veio do Rastro, da API ou foi cadastrado" },
  { id: "PREVIA_PRONTA", nome: "Prévia pronta", dica: "Tem página gerada esperando envio" },
  { id: "CONTATADO", nome: "Contatado", dica: "Recebeu a primeira mensagem" },
  { id: "RESPONDEU", nome: "Novo contato", dica: "Chamou ou respondeu; o bot está conversando" },
  { id: "BRIEFING", nome: "Briefing", dica: "Briefing da prévia coletado: falta montar a prévia" },
  { id: "PREVIA_ENVIADA", nome: "Prévia enviada", dica: "A pessoa recebeu a prévia" },
  { id: "NEGOCIANDO", nome: "Negociando", dica: "Link de pagamento enviado" },
  { id: "FECHADO", nome: "Pago", dica: "Pagou: o card chega aqui sozinho" },
  { id: "PRODUCAO", nome: "Em produção", dica: "Pago e com o briefing completo ou o pedido em mãos" },
  { id: "ENTREGUE", nome: "Entregue", dica: "Trabalho entregue" },
  { id: "DESCARTADO", nome: "Descartado", dica: "Saiu da esteira" },
] as const;

/** Etapas de quem já pagou (contam como fechado nos números). */
export const ETAPAS_GANHAS = ["FECHADO", "PRODUCAO", "ENTREGUE"] as const;
export const ganhou = (etapa: string) => (ETAPAS_GANHAS as readonly string[]).includes(etapa);

export type Etapa = (typeof ETAPAS)[number]["id"];
export const NOME_ETAPA = Object.fromEntries(ETAPAS.map((e) => [e.id, e.nome])) as Record<Etapa, string>;
export const ehEtapa = (v: unknown): v is Etapa => typeof v === "string" && ETAPAS.some((e) => e.id === v);
export const ordemEtapa = (e: string) => ETAPAS.findIndex((x) => x.id === e);

export const MOTIVOS = [
  { id: "nao_respondeu", nome: "Não respondeu" },
  { id: "sem_interesse", nome: "Sem interesse" },
  { id: "sem_whatsapp", nome: "Sem WhatsApp" },
  { id: "fora_do_perfil", nome: "Fora do perfil" },
  { id: "outro", nome: "Outro" },
] as const;
export type Motivo = (typeof MOTIVOS)[number]["id"];
export const NOME_MOTIVO = Object.fromEntries(MOTIVOS.map((m) => [m.id, m.nome])) as Record<Motivo, string>;
export const ehMotivo = (v: unknown): v is Motivo => typeof v === "string" && MOTIVOS.some((m) => m.id === v);

export const AGENTES: Record<string, string> = {
  RASTRO: "Rastro",
  PREVIAS: "Prévias",
  CONVERSA: "Conversa",
  CHECKOUT: "Checkout",
  VOCE: "Você",
  AGENTE: "Agente",
  IA: "IA",
};

export const brl = (centavos: number | null | undefined) =>
  ((centavos ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
