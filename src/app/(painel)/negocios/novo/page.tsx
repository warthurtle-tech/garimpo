import { Cabecalho, Caixa } from "@/components/blocos";
import { FormNegocio, SOBRE_O_CADASTRO } from "@/components/form-negocio";

export const metadata = { title: "Cadastrar negócio" };

export default function NovoNegocio() {
  return (
    <div className="max-w-[720px]">
      <Cabecalho titulo="Cadastrar negócio" voltar={{ href: "/esteira", texto: "Esteira" }} sub={SOBRE_O_CADASTRO} />
      <Caixa>
        <FormNegocio />
      </Caixa>
    </div>
  );
}
