import { redirect } from "next/navigation";

import { instalar } from "@/acoes/acesso";
import { Campo } from "@/components/blocos";
import { CampoSenha, Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Input } from "@/components/ui/input";
import { instalado } from "@/lib/config";
import { ehSqlite } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Instalar" };

export default async function Instalar() {
  if (await instalado()) redirect("/entrar");
  return (
    <TelaAcesso nomeSistema="Garimpo" titulo="Crie a sua conta" sub="Depois você liga o pagamento, o WhatsApp, o Rastro e o e-mail. Dá para pular qualquer um.">
      <Form acao={instalar}>
        <Campo rotulo="Seu nome">
          <Input name="nome" autoComplete="name" maxLength={80} required autoFocus />
        </Campo>
        <Campo rotulo="E-mail para entrar">
          <Input name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </Campo>
        <CampoSenha rotulo="Senha" dica="8 caracteres ou mais." name="senha" autoComplete="new-password" minLength={8} required />
        <Campo rotulo="Nome do sistema (opcional)" dica="Aparece no menu e nos e-mails. Dá para trocar depois.">
          <Input name="sistema" placeholder="Garimpo" maxLength={40} autoComplete="off" />
        </Campo>
        <Enviar size="lg" className="w-full">
          Criar conta
        </Enviar>
        <p className="text-muted-foreground">{ehSqlite() ? "Os dados ficam neste computador, na pasta dados." : "Os dados ficam no seu Postgres."}</p>
      </Form>
    </TelaAcesso>
  );
}
