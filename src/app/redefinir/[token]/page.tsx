import { redefinirSenha } from "@/acoes/acesso";
import { BotaoLink } from "@/components/blocos";
import { CampoSenha, Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { configGeral } from "@/lib/config";
import { sha256 } from "@/lib/cripto";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nova senha" };

export default async function Redefinir({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [{ nomeSistema }, t] = await Promise.all([configGeral(), db.tokenSenha.findUnique({ where: { hash: sha256(token) }, select: { usadoEm: true, expiraEm: true } })]);
  // Avisa antes de a pessoa inventar uma senha nova à toa.
  if (!t || t.usadoEm || t.expiraEm < new Date())
    return (
      <TelaAcesso nomeSistema={nomeSistema} titulo="Este link não vale mais" sub="Ele dura 1 hora e só funciona uma vez.">
        <BotaoLink href="/esqueci" size="lg" className="w-full">
          Pedir outro link
        </BotaoLink>
      </TelaAcesso>
    );
  return (
    <TelaAcesso nomeSistema={nomeSistema} titulo="Nova senha" sub="Os outros aparelhos saem da conta.">
      <Form acao={redefinirSenha} respostaAqui>
        <input type="hidden" name="token" value={token} />
        <CampoSenha rotulo="Senha nova" dica="8 caracteres ou mais." name="senha" autoComplete="new-password" minLength={8} required autoFocus />
        <Enviar size="lg" className="w-full">
          Salvar e entrar
        </Enviar>
      </Form>
    </TelaAcesso>
  );
}
