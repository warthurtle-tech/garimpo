import { SEMANA } from "@/lib/dias";

/** Escolher dias da semana. `domingo`: o número que a ação espera para domingo (0 ou 7). */
export function Dias({ marcados, domingo }: { marcados: number[]; domingo: 0 | 7 }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[14px] font-medium">Dias</legend>
      <div className="flex flex-wrap gap-1.5">
        {SEMANA.map((d) => {
          const valor = d.n || domingo;
          return (
            <label key={d.n} className="chip relative pointer-coarse:h-10">
              <input type="checkbox" name="dias" value={valor} defaultChecked={marcados.includes(valor)} className="absolute inset-0 cursor-pointer opacity-0" />
              {d.curto}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
