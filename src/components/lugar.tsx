import { Star } from "lucide-react";

import type { Lugar } from "@/lib/rastro";
import { classificarSite } from "@/lib/site";

export const ehCelular = (telefone: string | null) => !!telefone && /9\d{4}[-\s]?\d{4}/.test(telefone);

/** "4,8", "5,0" */
export const textoNota = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const textoTelefone = (telefone: string | null) => (!telefone ? "Sem telefone" : ehCelular(telefone) ? "Celular" : "Só telefone fixo");

/** O que faz valer a pena chamar (ou não): nota, site e telefone, em uma linha. */
export function Sinais({ lugar, comLink = false }: { lugar: Pick<Lugar, "nota" | "totalAvaliacoes" | "site" | "telefone">; comLink?: boolean }) {
  const site = classificarSite(lugar.site);
  const textoSite = site.tipo === "nenhum" ? "Sem site" : site.tipo === "social" ? site.rotulo.replace(/^só/, "Só") : "Tem site";
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-foreground/80">
      {lugar.nota !== null && (
        <span className="tabular-nums inline-flex items-center gap-1">
          <Star className="size-3.5 fill-current text-warning" strokeWidth={0} aria-hidden />
          <span>
            <span className="sr-only">Nota </span>
            {textoNota(lugar.nota)}
            {!!lugar.totalAvaliacoes && (
              <span className="text-muted-foreground">
                {" "}
                ({lugar.totalAvaliacoes.toLocaleString("pt-BR")}
                <span className="sr-only"> avaliações</span>)
              </span>
            )}
          </span>
        </span>
      )}
      {comLink && site.url ? (
        <a href={site.url} target="_blank" rel="noopener noreferrer" title={site.url} className="link">
          {textoSite}
        </a>
      ) : (
        <span>{textoSite}</span>
      )}
      <span>{textoTelefone(lugar.telefone)}</span>
    </span>
  );
}
