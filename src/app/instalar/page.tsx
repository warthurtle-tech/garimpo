import { redirect } from "next/navigation";

import { instalar } from "@/acoes/acesso";
import { CampoSenha, Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Campo } from "@/components/blocos";
import { instalado } from "@/lib/config";
import { ehSqlite } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Instalar" };

export default async function Instalar() {
  if (await instalado()) redirect("/entrar");
  return (
    <TelaAcesso nomeSistema="Garimpo" titulo="Crie a sua conta" sub="Depois você liga o pagamento, o WhatsApp, o Rastro e o e-mail. Dá para pular qualquer um.">
      <Form acao={instalar} className="flex flex-col gap-4">
        <Campo rotulo="Seu nome">
          <input name="nome" className="campo" autoComplete="name" maxLength={80} required autoFocus />
        </Campo>
        <Campo rotulo="E-mail para entrar">
          <input name="email" type="email" className="campo" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </Campo>
        <CampoSenha rotulo="Senha" dica="8 caracteres ou mais." name="senha" autoComplete="new-password" minLength={8} required />
        <Campo rotulo="Nome do sistema (opcional)" dica="Aparece no menu e nos e-mails. Dá para trocar depois.">
          <input name="sistema" className="campo" placeholder="Garimpo" maxLength={40} autoComplete="off" />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-1 w-full">Criar conta</Enviar>
        <p className="text-muted-foreground">{ehSqlite() ? "Os dados ficam neste computador, na pasta dados." : "Os dados ficam no seu Postgres."}</p>
      </Form>
    </TelaAcesso>
  );
}
