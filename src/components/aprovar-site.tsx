"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { aprovarSiteDoLead } from "@/acoes/sites";

/** Libera um site montado pela IA: o lead vai para "Prévia pronta" e o link passa a valer para envio. */
export function AprovarSite({ previaId, nome, aoAprovar }: { previaId: string; nome: string; aoAprovar?: () => void }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [indo, iniciar] = useTransition();
  const aprovar = () =>
    iniciar(async () => {
      const r = await aprovarSiteDoLead(previaId).catch(() => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." }));
      setErro(r.ok ? null : (r.mensagem ?? "Não deu certo. Tente de novo."));
      if (r.ok) aoAprovar?.();
      router.refresh();
    });
  return (
    <>
      <button type="button" className="btn btn-acao btn-sm" onClick={aprovar} disabled={indo} aria-label={`Aprovar site de ${nome}`}>
        <Check className="h-3.5 w-3.5" /> {indo ? "Aprovando…" : "Aprovar"}
      </button>
      {erro && (
        <span role="alert" className="basis-full text-[12px] text-erro">
          {erro}
        </span>
      )}
    </>
  );
}
