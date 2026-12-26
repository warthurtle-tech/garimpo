import { ArrowUpRightIcon } from "lucide-react";

import { removerConexao, salvarConexao } from "@/acoes/conexoes";
import { Campo, Lista } from "@/components/blocos";
import { CampoSugestoes } from "@/components/campo-sugestoes";
import { CampoCopiar, Confirmar, Enviar, Form } from "@/components/cliente";
import { Cod } from "@/components/codigo";
import { Caixinha } from "@/components/escolhas";
import { Expansivel } from "@/components/gaveta";
import { GuiaTokenCloudflare } from "@/components/guia-cloudflare";
import { LogoMarca } from "@/components/marcas";
import { BotaoTestar } from "@/components/testar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { grupo as pegarGrupo, type Campo as CampoDoCatalogo, type GrupoId, type Provedor } from "@/lib/catalogo";
import type { ResumoCampo } from "@/lib/config";

type Resumo = { ativo: string | null; provedores: Record<string, Record<string, ResumoCampo>> };

/** Os provedores de um grupo, um por linha: abrir mostra as chaves dele. Usado em Conexões e na instalação. */
export function Integracao({ grupoId, resumo, escolhido, proximo, webhooks }: { grupoId: GrupoId; resumo: Resumo; escolhido?: string; proximo?: string; webhooks?: Record<string, string[]> }) {
  const g = pegarGrupo(grupoId);
  // No Rastro não existe "a" fonte ativa: todas as salvas buscam juntas e os repetidos viram um.
  const emUso = (id: string) => (grupoId === "rastro" ? !!resumo.provedores[id] : resumo.ativo === id);
  const umSoPorLigar = g.provedores.length === 1 && !resumo.provedores[g.provedores[0].id] ? g.provedores[0].id : null;
  return (
    <Lista>
      {g.provedores.map((p) => {
        const salvo = resumo.provedores[p.id];
        return (
          <Expansivel
            key={`${grupoId}-${p.id}`}
            dentro
            marca={<LogoMarca id={p.id} />}
            titulo={p.nome}
            selo={emUso(p.id) ? <Badge variant="success">Em uso</Badge> : salvo ? <Badge variant="secondary">Salvo, sem uso</Badge> : null}
            resumo={p.resumo}
            acao={salvo ? "Abrir" : "Configurar"}
            aberto={p.id === (escolhido ?? umSoPorLigar)}
          >
            <Chaves grupoId={grupoId} p={p} salvo={salvo} emUso={emUso(p.id)} proximo={proximo} webhook={webhooks?.[p.id]?.[0]} />
          </Expansivel>
        );
      })}
    </Lista>
  );
}

function Chaves({ grupoId, p, salvo, emUso, proximo, webhook }: { grupoId: GrupoId; p: Provedor; salvo?: Record<string, ResumoCampo>; emUso: boolean; proximo?: string; webhook?: string }) {
  const temChave = p.campos.some((c) => c.secreto);
  return (
    <div className="flex flex-col gap-5">
      {p.ondePegar &&
        (p.id === "cloudflare_pages" ? (
          <GuiaTokenCloudflare link={p.ondePegar.link} dobrado={!!salvo} />
        ) : (
          <p className="text-foreground/80">
            Onde pegar:{" "}
            <a href={p.ondePegar.link} target="_blank" rel="noreferrer" className="link">
              {p.ondePegar.texto}
              <ArrowUpRightIcon className="ml-0.5 inline size-3.5 align-[-2px]" aria-hidden />
            </a>
          </p>
        )
      )}

      <Form acao={salvarConexao.bind(null, grupoId, p.id)} respostaAqui>
        {proximo && <input type="hidden" name="proximo" value={proximo} />}
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          {p.campos.map((c) => (
            <Entrada key={c.id} c={c} guardado={salvo?.[c.id]} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Enviar>{!salvo ? "Salvar e ligar" : emUso ? "Salvar" : "Salvar e usar este"}</Enviar>
          {salvo && <BotaoTestar grupo={grupoId} provedor={p.id} />}
        </div>
      </Form>

      {webhook && <CampoCopiar rotulo={`Endereço para o ${p.nome} avisar o Garimpo`} dica="Lá o nome é webhook. Copie e cole no painel deles." texto={webhook} />}

      {p.servico && (
        <p className="text-muted-foreground">
          Precisa do programa da pasta <Cod>{p.servico}</Cod> aberto. O comando <Cod>npm run tudo</Cod> abre todos.
        </p>
      )}

      {salvo &&
        (temChave ? (
          <Confirmar acao={removerConexao.bind(null, grupoId, p.id)} titulo={`Apagar as chaves de ${p.nome}?`} aviso="Para usar de novo, você vai precisar colar as chaves outra vez." sim="Apagar chaves" className="self-start">
            Apagar as chaves
          </Confirmar>
        ) : (
          <Confirmar acao={removerConexao.bind(null, grupoId, p.id)} titulo={`Parar de usar ${p.nome}?`} aviso="Os dados preenchidos aqui são apagados." sim="Parar de usar" className="self-start">
            Parar de usar
          </Confirmar>
        ))}
    </div>
  );
}

function Entrada({ c, guardado }: { c: CampoDoCatalogo; guardado?: ResumoCampo }) {
  if (c.tipo === "booleano")
    return (
      <Caixinha name={c.id} value="on" padrao={guardado?.mostra === "true"} className="sm:col-span-2">
        {c.rotulo}
      </Caixinha>
    );
  const jaTem = !!c.secreto && !!guardado?.preenchido;
  return (
    <Campo rotulo={c.opcional ? `${c.rotulo} (opcional)` : c.rotulo} dica={jaTem ? "Guardada. Deixe vazio para manter." : c.dica}>
      {c.sugestoes ? (
        <CampoSugestoes name={c.id} padrao={guardado?.mostra ?? ""} sugestoes={c.sugestoes} placeholder={c.exemplo} autoCapitalize="none" spellCheck={false} />
      ) : (
        <Input
          name={c.id}
          type={c.secreto ? "password" : c.tipo === "url" ? "url" : "text"}
          defaultValue={c.secreto ? "" : (guardado?.mostra ?? "")}
          placeholder={jaTem ? guardado!.mostra : c.exemplo}
          // "new-password": o navegador não coloca aqui a senha que você usa para entrar no Garimpo.
          autoComplete={c.secreto ? "new-password" : "off"}
          autoCapitalize="none"
          spellCheck={false}
        />
      )}
    </Campo>
  );
}
