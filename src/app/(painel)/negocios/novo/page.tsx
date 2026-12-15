import { FormNegocio, SOBRE_O_CADASTRO } from "@/components/form-negocio";
import { Cabecalho } from "@/components/ui";

export const metadata = { title: "Cadastrar negócio" };

export default function NovoNegocio() {
  return (
    <div className="max-w-[720px]">
      <Cabecalho titulo="Cadastrar negócio" voltar={{ href: "/esteira", texto: "Esteira" }} sub={SOBRE_O_CADASTRO} />
      <FormNegocio className="caixa p-4 sm:p-5" />
    </div>
  );
}
