import { editarNegocio, novoNegocio } from "@/acoes/operacao";
import { Campo } from "@/components/blocos";
import { CampoCidade } from "@/components/campo-cidade";
import { Enviar, Form } from "@/components/cliente";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { numeroLegivel } from "@/lib/telefone";

export const SOBRE_O_CADASTRO = "Só o nome é obrigatório. Se o WhatsApp já for de um negócio da esteira, ele abre no lugar.";

type Dados = { id: string; nome: string } & Record<"whatsapp" | "cidade" | "categoria" | "instagram" | "endereco" | "site" | "observacoes", string | null>;

/** Cadastro à mão (gaveta da Esteira e página própria) e, com `n`, a edição de quem já está na esteira. */
export function FormNegocio({ n }: { n?: Dados }) {
  return (
    <Form acao={n ? editarNegocio.bind(null, n.id) : novoNegocio} fecharAoSalvar={!!n}>
      <div className="grid gap-5 @lg/field-group:grid-cols-2">
        <Campo rotulo="Nome do negócio" className="@lg/field-group:col-span-2">
          <Input name="nome" defaultValue={n?.nome} maxLength={200} autoComplete="off" required autoFocus={!n} />
        </Campo>
        <Campo rotulo="WhatsApp" dica="DDD e número. De fora do Brasil, com + e o código do país.">
          <Input name="whatsapp" defaultValue={numeroLegivel(n?.whatsapp)} inputMode="tel" maxLength={30} autoComplete="off" className="tabular-nums" />
        </Campo>
        <Campo rotulo="Cidade">
          <CampoCidade valor={n?.cidade ?? ""} placeholder="" />
        </Campo>
        <Campo rotulo="Ramo">
          <Input name="categoria" defaultValue={n?.categoria ?? ""} placeholder="Ex.: barbearia" maxLength={120} autoComplete="off" />
        </Campo>
        <Campo rotulo="Instagram">
          <Input name="instagram" defaultValue={n?.instagram ?? ""} placeholder="@" maxLength={120} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </Campo>
        <Campo rotulo="Endereço" className="@lg/field-group:col-span-2">
          <Input name="endereco" defaultValue={n?.endereco ?? ""} maxLength={300} autoComplete="off" />
        </Campo>
        {n && (
          <Campo rotulo="Site" className="@lg/field-group:col-span-2">
            <Input name="site" defaultValue={n.site ?? ""} maxLength={300} inputMode="url" autoComplete="off" autoCapitalize="none" />
          </Campo>
        )}
        <Campo rotulo="Observações" className="@lg/field-group:col-span-2">
          <Textarea name="observacoes" defaultValue={n?.observacoes ?? ""} maxLength={4000} className="min-h-20" />
        </Campo>
      </div>
      <Enviar>{n ? "Salvar" : "Cadastrar negócio"}</Enviar>
    </Form>
  );
}
