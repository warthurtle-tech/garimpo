import { novoNegocio } from "@/acoes/operacao";
import { Campo } from "@/components/blocos";
import { CampoCidade } from "@/components/campo-cidade";
import { Enviar, Form } from "@/components/cliente";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const SOBRE_O_CADASTRO = "Só o nome é obrigatório. Se o WhatsApp já for de um negócio da esteira, ele abre no lugar.";

/** Cadastro à mão: o mesmo na gaveta da Esteira e na página própria. */
export function FormNegocio() {
  return (
    <Form acao={novoNegocio}>
      <div className="grid gap-5 @lg/field-group:grid-cols-2">
        <Campo rotulo="Nome do negócio" className="@lg/field-group:col-span-2">
          <Input name="nome" maxLength={200} autoComplete="off" required autoFocus />
        </Campo>
        <Campo rotulo="WhatsApp" dica="DDD e número. De fora do Brasil, com + e o código do país.">
          <Input name="whatsapp" inputMode="tel" maxLength={30} autoComplete="off" className="tabular-nums" />
        </Campo>
        <Campo rotulo="Cidade">
          <CampoCidade placeholder="" />
        </Campo>
        <Campo rotulo="Ramo">
          <Input name="categoria" placeholder="Ex.: barbearia" maxLength={120} autoComplete="off" />
        </Campo>
        <Campo rotulo="Instagram">
          <Input name="instagram" placeholder="@" maxLength={120} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </Campo>
        <Campo rotulo="Endereço" className="@lg/field-group:col-span-2">
          <Input name="endereco" maxLength={300} autoComplete="off" />
        </Campo>
        <Campo rotulo="Observações" className="@lg/field-group:col-span-2">
          <Textarea name="observacoes" maxLength={4000} className="min-h-20" />
        </Campo>
      </div>
      <Enviar>Cadastrar negócio</Enviar>
    </Form>
  );
}
