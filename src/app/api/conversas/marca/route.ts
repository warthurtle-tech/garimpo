import { ok, rota } from "@/lib/api";
import { marcaConversas } from "@/lib/marca-conversas";

/** A tela de Conversas pergunta aqui se chegou ou saiu alguma coisa. */
export const GET = rota(async () => ok({ marca: await marcaConversas() }));
