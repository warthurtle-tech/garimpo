import { Varias } from "@/components/escolhas";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { SEMANA } from "@/lib/dias";

/** Escolher dias da semana. `domingo`: o número que a ação espera para domingo (0 ou 7). */
export function Dias({ marcados, domingo }: { marcados: number[]; domingo: 0 | 7 }) {
  return (
    <FieldSet className="gap-0">
      <FieldLegend variant="label">Dias</FieldLegend>
      <Varias name="dias" aria-label="Dias" className="max-sm:grid max-sm:w-full max-sm:grid-cols-7 max-sm:*:min-w-0 max-sm:*:px-0" padrao={marcados.map(String)} opcoes={SEMANA.map((d) => ({ valor: String(d.n || domingo), rotulo: d.curto }))} />
    </FieldSet>
  );
}
