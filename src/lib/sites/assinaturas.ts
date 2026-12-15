/**
 * Sites montados pelas assinaturas do dono (Claude, Gemini, ChatGPT), que rodam no
 * computador dele pelo T3 Code. Aqui ficam os tipos e as regras que a tela também usa.
 */

export const IAS_SITE = [
  { id: "claude", nome: "Claude", marca: "claude" },
  { id: "gemini", nome: "Gemini", marca: "google" },
  { id: "chatgpt", nome: "ChatGPT", marca: "openai" },
] as const;

export type IdIa = (typeof IAS_SITE)[number]["id"];
export const IDS_IA = IAS_SITE.map((i) => i.id) as [IdIa, ...IdIa[]];
export const nomeIa = (id: string | null | undefined) => IAS_SITE.find((i) => i.id === id)?.nome ?? (id === "api" ? "IA com chave" : null);

/** "" = divide sozinho entre as ligadas. */
export type EscolhaIa = "" | IdIa;

export type ConfigSites = {
  /** assinaturas: o montador no computador. api: a IA com chave de Conexões. */
  por: "assinaturas" | "api";
  /** revezar: um site para cada uma. ordem: usa a primeira até o limite, depois a próxima. */
  divisao: "revezar" | "ordem";
  ordem: IdIa[];
  ligadas: IdIa[];
  /** Quanto do limite fica guardado para o uso do dono (%). */
  reserva: number;
  modelos: Partial<Record<IdIa, string>>;
};

export const SITES_PADRAO: ConfigSites = { por: "assinaturas", divisao: "revezar", ordem: [...IDS_IA], ligadas: [...IDS_IA], reserva: 10, modelos: {} };

/** O que o montador conta de cada IA. */
export type EstadoIa = {
  id: IdIa;
  pronta: boolean;
  /** Por que não está pronta, em português. */
  motivo: string | null;
  plano: string | null;
  limites: { nome: string; usado: number; volta: string | null }[];
  /** Modelo que o montador usa se ninguém escolher outro. */
  modelo: string;
  modelos: { id: string; nome: string }[];
};

export type Montador = { ligado: boolean; visto: string | null; computador: string | null; aviso: string | null; ias: EstadoIa[] };

export const horaVolta = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", " às") : null);

/** null = pode usar agora; senão, o motivo. Limite cuja hora de voltar já passou não conta. */
export function parada(e: EstadoIa | undefined, reserva: number): string | null {
  if (!e) return "Não encontrada neste computador.";
  if (!e.pronta) return e.motivo ?? "Não está pronta no T3 Code.";
  const cheio = e.limites.filter((l) => l.usado >= 100 - reserva && !(l.volta && new Date(l.volta) < new Date())).sort((a, b) => (b.volta ?? "").localeCompare(a.volta ?? ""))[0];
  if (!cheio) return null;
  const volta = horaVolta(cheio.volta);
  return `${Math.round(cheio.usado)}% do limite ${cheio.nome} usado${volta ? `, volta em ${volta}` : ""}.`;
}
