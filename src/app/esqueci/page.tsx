import { pedirNovaSenha } from "@/acoes/acesso";
import { BotaoLink, Campo } from "@/components/blocos";
import { Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Input } from "@/components/ui/input";
import { ativo, configGeral } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Esqueci a senha" };

export default async function Esqueci() {
  const [{ nomeSistema }, email] = await Promise.all([configGeral(), ativo("email")]);
  return (
    <TelaAcesso
      nomeSistema={nomeSistema}
      titulo="Trocar a senha"
      sub={email ? "Mandamos um link para o seu e-mail." : "O e-mail não está ligado: o link aparece na janela do programa, no computador onde o Garimpo roda."}
    >
      <Form acao={pedirNovaSenha} respostaAqui>
        <Campo rotulo="E-mail da conta">
          <Input name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
        </Campo>
        <Enviar size="lg" className="w-full">
          {email ? "Mandar o link" : "Criar o link"}
        </Enviar>
      </Form>
      <BotaoLink href="/entrar" variant="link" className="w-full">
        Voltar para entrar
      </BotaoLink>
    </TelaAcesso>
  );
}
