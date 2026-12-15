import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { novoUsuario, removerUsuario, salvarConta, salvarOQueVende, salvarSistema, trocarSenha } from "@/acoes/material";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { Cabecalho, Campo, Linha } from "@/components/ui";
import { configGeral, configOferta } from "@/lib/config";
import { db, ehSqlite } from "@/lib/db";
import { FORA_DO_MENU } from "@/lib/fora-do-menu";
import { TIPOS_OFERTA } from "@/lib/oferta";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Conta" };

export default async function Conta() {
  const eu = await exigirUsuario();
  const [geral, usuarios, oferta] = await Promise.all([configGeral(), db.usuario.findMany({ orderBy: { criadoEm: "asc" }, select: { id: true, nome: true, email: true } }), configOferta()]);
  const tipoOferta = TIPOS_OFERTA.find((x) => x.id === oferta.tipo) ?? TIPOS_OFERTA[0];
  return (
    <div className="max-w-[720px]">
      <Cabecalho titulo="Conta" />

      <Grupo titulo="Você">
        <Expansivel dentro titulo="Nome e e-mail" resumo={`${eu.nome}, ${eu.email}`}>
          <Form acao={salvarConta} fecharAoSalvar className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Nome">
                <input name="nome" defaultValue={eu.nome} className="campo" maxLength={80} autoComplete="name" required />
              </Campo>
              <Campo rotulo="E-mail para entrar">
                <input name="email" type="email" defaultValue={eu.email} className="campo" autoComplete="email" required />
              </Campo>
            </div>
            <Enviar className="btn btn-acao self-start">Salvar</Enviar>
          </Form>
        </Expansivel>
        <Expansivel dentro titulo="Senha" resumo="Ao trocar, os outros aparelhos saem da conta." acao="Trocar">
          <Form acao={trocarSenha} limparAoSalvar className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Senha atual">
                <input name="atual" type="password" className="campo" autoComplete="current-password" required />
              </Campo>
              <Campo rotulo="Senha nova" dica="8 caracteres ou mais.">
                <input name="nova" type="password" className="campo" autoComplete="new-password" minLength={8} required />
              </Campo>
            </div>
            <Enviar className="btn btn-acao self-start">Trocar senha</Enviar>
          </Form>
        </Expansivel>
      </Grupo>

      <Grupo titulo="Sistema">
        <Expansivel dentro titulo="O que você vende" resumo={oferta.descricao ? `${tipoOferta.nome}. ${oferta.descricao.slice(0, 90)}${oferta.descricao.length > 90 ? "…" : ""}` : tipoOferta.nome}>
          <Form acao={salvarOQueVende} fecharAoSalvar className="flex flex-col gap-5">
            <fieldset>
              <legend className="text-[14px] font-medium">Ramo</legend>
              <p className="text-[13px] text-tinta-3">Muda quem aparece com mais chance no mapa e o que a IA fala nas conversas.</p>
              <div className="mt-2 grid sm:grid-cols-2 sm:gap-x-5">
                {TIPOS_OFERTA.map((x) => (
                  <label key={x.id} className="flex cursor-pointer items-start gap-2.5 py-2">
                    <input type="radio" name="tipo" value={x.id} defaultChecked={x.id === oferta.tipo} className="caixinha mt-0.5" />
                    <span className="min-w-0">
                      <span className="block text-[14px]">{x.nome}</span>
                      <span className="block text-[13px] text-tinta-3">Mais chance: {x.quente}.</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Campo rotulo="O que você vende, do seu jeito" dica="Preço, prazo e o que está incluso. A IA lê isto e não inventa nada além.">
              <textarea name="descricao" rows={4} maxLength={1200} defaultValue={oferta.descricao} className="campo" placeholder={tipoOferta.exemplo} />
            </Campo>
            <Campo rotulo="Para quem (opcional)">
              <input name="publico" maxLength={400} defaultValue={oferta.publico} className="campo" placeholder="Ex.: clínicas, academias e restaurantes da minha cidade" />
            </Campo>
            <Enviar className="btn btn-acao self-start">Salvar</Enviar>
          </Form>
        </Expansivel>
        <Expansivel dentro titulo="Nome e endereço" resumo={`${geral.nomeSistema}, ${geral.appUrl || "endereço descoberto sozinho"}`}>
          <Form acao={salvarSistema} fecharAoSalvar className="flex flex-col gap-4">
            <Campo rotulo="Nome do sistema" dica="Aparece no menu, na tela de entrar e nos e-mails.">
              <input name="nomeSistema" defaultValue={geral.nomeSistema} className="campo" maxLength={40} />
            </Campo>
            <Campo rotulo="Endereço público" dica="Vai nos links de prévia e de pagamento. Vazio, o Garimpo descobre sozinho.">
              <input name="appUrl" type="url" inputMode="url" defaultValue={geral.appUrl} className="campo" placeholder="https://garimpo.seudominio.com" autoCapitalize="none" spellCheck={false} />
            </Campo>
            <Campo rotulo="Quantos dias a prévia fica no ar">
              <input name="validade" type="number" inputMode="numeric" min={1} max={365} defaultValue={geral.validadePreviaDias} className="campo num max-w-[120px]" />
            </Campo>
            <Enviar className="btn btn-acao self-start">Salvar</Enviar>
          </Form>
        </Expansivel>
        <Linha
          titulo="Banco de dados"
          texto={
            <>
              {ehSqlite() ? "SQLite, na pasta " : "Postgres. "}
              {ehSqlite() && <code className="cod">dados</code>}
              {ehSqlite() && ". "}
              Para trocar, mude <code className="cod">DATABASE_URL</code> no arquivo <code className="cod">.env</code> e rode <code className="cod">npm run db</code>.
            </>
          }
        />
      </Grupo>

      <Grupo
        titulo="Quem entra no painel"
        acao={
          <Gaveta rotulo="Adicionar pessoa" botao="btn btn-linha btn-sm" titulo="Adicionar pessoa" descricao="Entra com este e-mail e senha e vê tudo.">
            <Form acao={novoUsuario} fecharAoSalvar className="flex flex-col gap-4">
              <Campo rotulo="Nome">
                <input name="nome" className="campo" maxLength={80} autoComplete="off" required />
              </Campo>
              <Campo rotulo="E-mail">
                <input name="email" type="email" className="campo" autoComplete="off" required />
              </Campo>
              <Campo rotulo="Senha inicial" dica="8 caracteres ou mais. A pessoa pode trocar depois, nesta mesma tela.">
                <input name="senha" type="password" className="campo" autoComplete="new-password" minLength={8} required />
              </Campo>
              <Enviar className="btn btn-acao btn-lg">Adicionar pessoa</Enviar>
            </Form>
          </Gaveta>
        }
      >
        {usuarios.map((u) => (
          <Linha key={u.id} titulo={u.nome} selo={u.id === eu.id ? <span className="selo">Você</span> : null} texto={u.email}>
            {u.id !== eu.id && (
              <form action={removerUsuario.bind(null, u.id)}>
                <Confirmar titulo={`Remover ${u.nome} do painel?`} aviso="A pessoa sai na hora e perde o acesso. O que ela fez continua aqui." sim="Remover" className="btn btn-perigo btn-sm">
                  Remover
                </Confirmar>
              </form>
            )}
          </Linha>
        ))}
      </Grupo>

      <Grupo titulo="Outras telas">
        {FORA_DO_MENU.map((x) => (
          <Link key={x.href} href={x.href} className="linha-clicavel flex min-h-[60px] items-center gap-4 px-4 py-3 focus-visible:outline-offset-[-2px] sm:px-5">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{x.nome}</span>
              <span className="block text-[13px] text-tinta-3">{x.texto}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-tinta-3" aria-hidden />
          </Link>
        ))}
      </Grupo>
    </div>
  );
}

function Grupo({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-8">
      <div className="mb-2.5 flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-[15px]">{titulo}</h2>
        {acao}
      </div>
      <div className="caixa lista">{children}</div>
    </section>
  );
}
