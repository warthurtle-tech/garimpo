"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { aprovarSiteDoLead } from "@/acoes/sites";
import { DoisTextos, Esperando, SEM_RESPOSTA } from "@/components/cliente";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

/** Libera um site montado pela IA: o lead vai para "Prévia pronta" e o link passa a valer para envio. */
export function AprovarSite({ previaId, nome }: { previaId: string; nome: string }) {
  const router = useRouter();
  const [indo, iniciar] = useTransition();
  const aprovar = () =>
    iniciar(async () => {
      const r = await aprovarSiteDoLead(previaId).catch(() => ({ ok: false, mensagem: SEM_RESPOSTA }));
      toast.add({ title: r.ok ? `Site de ${nome} aprovado` : (r.mensagem ?? "Não deu certo. Tente de novo."), type: r.ok ? "success" : "error" });
      router.refresh();
    });
  return (
    <Button size="sm" onClick={aprovar} disabled={indo} aria-label={`Aprovar site de ${nome}`}>
      <DoisTextos um="Aprovar" outro={<Esperando />} trocado={indo} />
    </Button>
  );
}
