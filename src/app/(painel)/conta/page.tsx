import { ChevronRightIcon } from "lucide-react";

import { novoUsuario, removerUsuario, salvarConta, salvarOQueVende, salvarSistema, trocarSenha } from "@/acoes/material";
import { Cabecalho, Campo, Linha, Lista, Secao } from "@/components/blocos";
import { CampoSenha, Confirmar, Enviar, Form } from "@/components/cliente";
import { Cod } from "@/components/codigo";
import { Alternativas } from "@/components/escolhas";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { Badge } from "@/components/ui/badge";
import { FieldDescription, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
    <div className="max-w-180">
      <Cabecalho titulo="Conta" />
      <div className="flex flex-col gap-8">
        <Secao titulo="Você">
          <Lista>
            <Expansivel dentro titulo="Nome e e-mail" resumo={`${eu.nome}, ${eu.email}`}>
              <Form acao={salvarConta} fecharAoSalvar>
                <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                  <Campo rotulo="Nome">
                    <Input name="nome" defaultValue={eu.nome} maxLength={80} autoComplete="name" required />
                  </Campo>
                  <Campo rotulo="E-mail para entrar">
                    <Input name="email" type="email" defaultValue={eu.email} autoComplete="email" required />
                  </Campo>
                </div>
                <Enviar>Salvar</Enviar>
              </Form>
            </Expansivel>
            <Expansivel dentro titulo="Senha" resumo="Ao trocar, os outros aparelhos saem da conta." acao="Trocar">
              <Form acao={trocarSenha} limparAoSalvar fecharAoSalvar>
                <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                  <CampoSenha rotulo="Senha atual" name="atual" autoComplete="current-password" required />
                  <CampoSenha rotulo="Senha nova" dica="8 caracteres ou mais." name="nova" autoComplete="new-password" minLength={8} required />
                </div>
                <Enviar>Trocar senha</Enviar>
              </Form>
            </Expansivel>
          </Lista>
        </Secao>

        <Secao titulo="Sistema">
          <Lista>
            <Expansivel dentro titulo="O que você vende" resumo={oferta.descricao ? `${tipoOferta.nome}. ${oferta.descricao.slice(0, 90)}${oferta.descricao.length > 90 ? "…" : ""}` : tipoOferta.nome}>
              <Form acao={salvarOQueVende} fecharAoSalvar>
                <FieldSet>
                  <FieldLegend variant="label">Ramo</FieldLegend>
                  <FieldDescription>Muda quem aparece com mais chance no mapa e o que a IA fala nas conversas.</FieldDescription>
                  <Alternativas aria-label="Ramo" name="tipo" padrao={oferta.tipo} opcoes={TIPOS_OFERTA.map((x) => ({ valor: x.id, rotulo: x.nome, dica: `Mais chance: ${x.quente}.` }))} className="gap-x-5 gap-y-4 sm:grid-cols-2" />
                </FieldSet>
                <Campo rotulo="O que você vende, do seu jeito" dica="Preço, prazo e o que está incluso. A IA lê isto e não inventa nada além.">
                  <Textarea name="descricao" maxLength={1200} defaultValue={oferta.descricao} className="min-h-24" placeholder={tipoOferta.exemplo} />
                </Campo>
                <Campo rotulo="Para quem (opcional)">
                  <Input name="publico" maxLength={400} defaultValue={oferta.publico} placeholder="Ex.: clínicas, academias e restaurantes da minha cidade" />
                </Campo>
                <Enviar>Salvar</Enviar>
              </Form>
            </Expansivel>
            <Expansivel dentro titulo="Nome e endereço" resumo={`${geral.nomeSistema}, ${geral.appUrl || "endereço descoberto sozinho"}`}>
              <Form acao={salvarSistema} fecharAoSalvar>
                <Campo rotulo="Nome do sistema" dica="Aparece no menu, na tela de entrar e nos e-mails.">
                  <Input name="nomeSistema" defaultValue={geral.nomeSistema} maxLength={40} />
                </Campo>
                <Campo rotulo="Endereço público" dica="Vai nos links de prévia e de pagamento. Vazio, o Garimpo descobre sozinho.">
                  <Input name="appUrl" type="url" inputMode="url" defaultValue={geral.appUrl} placeholder="https://garimpo.seudominio.com" autoCapitalize="none" spellCheck={false} />
                </Campo>
                <Campo rotulo="Quantos dias a prévia fica no ar">
                  <Input name="validade" type="number" inputMode="numeric" min={1} max={365} defaultValue={geral.validadePreviaDias} className="max-w-30 tabular-nums" />
                </Campo>
                <Enviar>Salvar</Enviar>
              </Form>
            </Expansivel>
            <Linha
              titulo="Banco de dados"
              texto={
                <>
                  {ehSqlite() ? (
                    <>
                      SQLite, na pasta <Cod>dados</Cod>.{" "}
                    </>
                  ) : (
                    "Postgres. "
                  )}
                  Para trocar, mude <Cod>DATABASE_URL</Cod> no arquivo <Cod>.env</Cod> e rode <Cod>npm run db</Cod>.
                </>
              }
            />
          </Lista>
        </Secao>

        <Secao
          titulo="Quem entra no painel"
          acoes={
            <Gaveta rotulo="Adicionar pessoa" variant="outline" size="sm" titulo="Adicionar pessoa" descricao="Entra com este e-mail e senha e vê tudo.">
              <Form acao={novoUsuario} fecharAoSalvar>
                <Campo rotulo="Nome">
                  <Input name="nome" maxLength={80} autoComplete="off" required />
                </Campo>
                <Campo rotulo="E-mail">
                  <Input name="email" type="email" autoComplete="off" required />
                </Campo>
                <CampoSenha rotulo="Senha inicial" dica="8 caracteres ou mais. A pessoa pode trocar depois, nesta mesma tela." name="senha" autoComplete="new-password" minLength={8} required />
                <Enviar>Adicionar pessoa</Enviar>
              </Form>
            </Gaveta>
          }
        >
          <Lista>
            {usuarios.map((u) => (
              <Linha key={u.id} titulo={u.nome} selo={u.id === eu.id && <Badge variant="secondary">Você</Badge>} texto={u.email}>
                {u.id !== eu.id && (
                  <Confirmar acao={removerUsuario.bind(null, u.id)} titulo={`Remover ${u.nome} do painel?`} aviso="A pessoa sai na hora e perde o acesso. O que ela fez continua aqui." sim="Remover" variant="outline">
                    Remover
                  </Confirmar>
                )}
              </Linha>
            ))}
          </Lista>
        </Secao>

        <Secao titulo="Outras telas">
          <Lista>
            {FORA_DO_MENU.map((x) => (
              <Linha key={x.href} href={x.href} titulo={x.nome} texto={x.texto}>
                <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
              </Linha>
            ))}
          </Lista>
        </Secao>
      </div>
    </div>
  );
}
