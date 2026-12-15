import Link from "next/link";
import { redirect } from "next/navigation";

import { entrar } from "@/acoes/acesso";
import { CampoSenha, Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Campo } from "@/components/ui";
import { configGeral, instalado } from "@/lib/config";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Entrar" };

export default async function Entrar() {
  if (!(await instalado())) redirect("/instalar");
  if (await usuarioAtual()) redirect("/");
  const { nomeSistema } = await configGeral();
  return (
    <TelaAcesso nomeSistema={nomeSistema} titulo="Entrar">
      <Form acao={entrar} className="flex flex-col gap-4">
        <Campo rotulo="E-mail">
          <input name="email" type="email" className="campo" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
        </Campo>
        <CampoSenha rotulo="Senha" name="senha" autoComplete="current-password" required />
        <Enviar className="btn btn-acao btn-lg mt-1 w-full" pendente="Entrando…">
          Entrar
        </Enviar>
      </Form>
      <p className="mt-4 text-center">
        <Link href="/esqueci" className="link inline-flex min-h-11 items-center text-[14px]">
          Esqueci a senha
        </Link>
      </p>
    </TelaAcesso>
  );
}
