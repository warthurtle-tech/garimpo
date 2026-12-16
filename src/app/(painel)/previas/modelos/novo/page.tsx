import { criarModelo } from "@/acoes/material";
import { Enviar, Form } from "@/components/cliente";
import { ImportarHtml } from "@/components/importar-html";
import { Cabecalho, Campo } from "@/components/blocos";

export const metadata = { title: "Importar modelo" };

export default function NovoModelo() {
  return (
    <div className="mx-auto max-w-[640px]">
      <Cabecalho titulo="Importar modelo" voltar={{ href: "/previas?ver=modelos", texto: "Modelos" }} sub="Traga a página de um site que você já fez. Depois você escolhe o que muda para cada cliente." />
      <Form acao={criarModelo} className="caixa p-4 sm:p-5">
        <div className="flex flex-col gap-5">
          <Campo rotulo="Nome do modelo">
            <input name="nome" className="campo" placeholder="Ex.: clínica, tons claros" required />
          </Campo>
          <ImportarHtml />
          <div>
            <Enviar pendente="Importando…">Importar modelo</Enviar>
          </div>
        </div>
      </Form>
    </div>
  );
}
