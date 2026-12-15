import Link from "next/link";

import { pedirNovaSenha } from "@/acoes/acesso";
import { Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Campo } from "@/components/ui";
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
      <Form acao={pedirNovaSenha} className="flex flex-col gap-4">
        <Campo rotulo="E-mail da conta">
          <input name="email" type="email" className="campo" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-1 w-full">{email ? "Mandar o link" : "Criar o link"}</Enviar>
      </Form>
      <p className="mt-4 text-center">
        <Link href="/entrar" className="link inline-flex min-h-11 items-center text-[14px]">
          Voltar para entrar
        </Link>
      </p>
    </TelaAcesso>
  );
}
