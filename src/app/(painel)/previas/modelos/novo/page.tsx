import { criarModelo } from "@/acoes/material";
import { Cabecalho, Campo } from "@/components/blocos";
import { Enviar, Form } from "@/components/cliente";
import { ImportarHtml } from "@/components/importar-html";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Importar modelo" };

export default async function NovoModelo() {
  await exigirUsuario();
  return (
    <div className="max-w-160">
      <Cabecalho titulo="Importar modelo" voltar={{ href: "/previas?ver=modelos", texto: "Modelos" }} sub="Traga a página de um site que você já fez. Depois você escolhe o que muda para cada cliente." />
      <Card>
        <CardContent>
          <Form acao={criarModelo}>
            <Campo rotulo="Nome do modelo">
              <Input name="nome" placeholder="Ex.: clínica, tons claros" required />
            </Campo>
            <ImportarHtml />
            <Enviar pendente="Importando…">Importar modelo</Enviar>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
