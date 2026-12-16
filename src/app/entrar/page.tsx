import { redirect } from "next/navigation";

import { entrar } from "@/acoes/acesso";
import { BotaoLink, Campo } from "@/components/blocos";
import { CampoSenha, Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Input } from "@/components/ui/input";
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
      <Form acao={entrar}>
        <Campo rotulo="E-mail">
          <Input name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
        </Campo>
        <CampoSenha rotulo="Senha" name="senha" autoComplete="current-password" required />
        <Enviar size="lg" className="w-full" pendente="Entrando…">
          Entrar
        </Enviar>
      </Form>
      <BotaoLink href="/esqueci" variant="link" className="w-full">
        Esqueci a senha
      </BotaoLink>
    </TelaAcesso>
  );
}
