import { novoNegocio } from "@/acoes/operacao";
import { CampoCidade } from "@/components/campo-cidade";
import { Enviar, Form } from "@/components/cliente";
import { Campo } from "@/components/ui";

export const SOBRE_O_CADASTRO = "Só o nome é obrigatório. Se o WhatsApp já for de um negócio da esteira, ele abre no lugar.";

/** Cadastro à mão: o mesmo na gaveta da Esteira e na página própria. */
export function FormNegocio({ className }: { className?: string }) {
  return (
    <Form acao={novoNegocio} className={`@container ${className ?? ""}`}>
      <div className="grid gap-4 @lg:grid-cols-2">
        <div className="@lg:col-span-2">
          <Campo rotulo="Nome do negócio">
            <input name="nome" className="campo" maxLength={200} autoComplete="off" required autoFocus />
          </Campo>
        </div>
        <Campo rotulo="WhatsApp" dica="DDD e número. De fora do Brasil, com + e o código do país.">
          <input name="whatsapp" className="campo num" inputMode="tel" maxLength={30} autoComplete="off" />
        </Campo>
        <Campo rotulo="Cidade">
          <CampoCidade placeholder="" />
        </Campo>
        <Campo rotulo="Ramo">
          <input name="categoria" className="campo" placeholder="Ex.: barbearia" maxLength={120} autoComplete="off" />
        </Campo>
        <Campo rotulo="Instagram">
          <input name="instagram" className="campo" placeholder="@" maxLength={120} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </Campo>
        <div className="@lg:col-span-2">
          <Campo rotulo="Endereço">
            <input name="endereco" className="campo" maxLength={300} autoComplete="off" />
          </Campo>
        </div>
        <div className="@lg:col-span-2">
          <Campo rotulo="Observações">
            <textarea name="observacoes" rows={3} className="campo" maxLength={4000} />
          </Campo>
        </div>
      </div>
      <Enviar className="btn btn-acao mt-5">Cadastrar negócio</Enviar>
    </Form>
  );
}
