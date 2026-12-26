import { ok, rota } from "@/lib/api";
import { apagarBuscaDaMemoria } from "@/lib/achados";

/** Apaga uma busca da memória. Lugares achados só por ela vão junto; os que estão na esteira ficam. */
export const DELETE = rota<{ id: string }>(async (_req, _quem, { id }) => {
  await apagarBuscaDaMemoria(id);
  return ok({ apagada: id });
});
