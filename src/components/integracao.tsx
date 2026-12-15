import { ArrowUpRight } from "lucide-react";

import { removerConexao, salvarConexao } from "@/acoes/conexoes";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { GuiaTokenCloudflare } from "@/components/guia-cloudflare";
import { LogoMarca } from "@/components/marcas";
import { BotaoTestar } from "@/components/testar";
import { Campo } from "@/components/ui";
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
    <div className="caixa lista">
      {g.provedores.map((p) => {
        const salvo = resumo.provedores[p.id];
        return (
          <Expansivel
            key={`${grupoId}-${p.id}`}
            dentro
            marca={<LogoMarca id={p.id} tamanho={28} />}
            titulo={p.nome}
            selo={emUso(p.id) ? <span className="selo selo-ok">Em uso</span> : salvo ? <span className="selo">Salvo, sem uso</span> : null}
            resumo={p.resumo}
            acao={salvo ? "Abrir" : "Configurar"}
            aberto={p.id === (escolhido ?? umSoPorLigar)}
          >
            <Chaves grupoId={grupoId} p={p} salvo={salvo} emUso={emUso(p.id)} proximo={proximo} webhook={webhooks?.[p.id]?.[0]} />
          </Expansivel>
        );
      })}
    </div>
  );
}

function Chaves({ grupoId, p, salvo, emUso, proximo, webhook }: { grupoId: GrupoId; p: Provedor; salvo?: Record<string, ResumoCampo>; emUso: boolean; proximo?: string; webhook?: string }) {
  const temChave = p.campos.some((c) => c.secreto);
  const onde = p.ondePegar && (
    <a href={p.ondePegar.link} target="_blank" rel="noreferrer" className="link">
      {p.ondePegar.texto}
      <ArrowUpRight className="ml-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
    </a>
  );
  return (
    <div className="flex flex-col gap-5 pt-1">
      {p.id === "cloudflare_pages" ? <GuiaTokenCloudflare dobrado={!!salvo} /> : onde && <p className="text-[14px] text-tinta-2">Onde pegar: {onde}</p>}

      <Form acao={salvarConexao.bind(null, grupoId, p.id)} className="flex flex-col gap-4">
        {proximo && <input type="hidden" name="proximo" value={proximo} />}
        <div className="grid gap-4 sm:grid-cols-2">
          {p.campos.map((c) => (
            <Entrada key={c.id} c={c} guardado={salvo?.[c.id]} sugestoes={`sug-${grupoId}-${p.id}-${c.id}`} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Enviar className="btn btn-acao">{!salvo ? "Salvar e ligar" : emUso ? "Salvar" : "Salvar e usar este"}</Enviar>
          {salvo && <BotaoTestar grupo={grupoId} provedor={p.id} />}
        </div>
      </Form>

      {webhook && (
        <div>
          <p className="text-[14px] font-medium">Endereço para o {p.nome} avisar o Garimpo</p>
          <p className="text-[13px] text-tinta-3">Lá o nome é webhook. Copie e cole no painel deles.</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="codigo min-w-0 flex-1 truncate px-3 py-2">{webhook}</code>
            <Copiar texto={webhook} />
          </div>
        </div>
      )}

      {p.servico && (
        <p className="text-[13px] text-tinta-3">
          Precisa do programa da pasta <code className="cod">{p.servico}</code> aberto. O comando <code className="cod">npm run tudo</code> abre todos.
        </p>
      )}

      {salvo && (
        <form action={removerConexao.bind(null, grupoId, p.id)}>
          {temChave ? (
            <Confirmar titulo={`Apagar as chaves de ${p.nome}?`} aviso="Para usar de novo, você vai precisar colar as chaves outra vez." sim="Apagar chaves" className="btn btn-perigo btn-sm">
              Apagar as chaves
            </Confirmar>
          ) : (
            <Confirmar titulo={`Parar de usar ${p.nome}?`} aviso="Os dados preenchidos aqui são apagados." sim="Parar de usar" className="btn btn-perigo btn-sm">
              Parar de usar
            </Confirmar>
          )}
        </form>
      )}
    </div>
  );
}

function Entrada({ c, guardado, sugestoes }: { c: CampoDoCatalogo; guardado?: ResumoCampo; sugestoes: string }) {
  if (c.tipo === "booleano")
    return (
      <label className="flex items-center gap-2.5 text-[14px] sm:col-span-2">
        <input type="checkbox" name={c.id} defaultChecked={guardado?.mostra === "true"} className="caixinha" />
        {c.rotulo}
      </label>
    );
  const jaTem = !!c.secreto && !!guardado?.preenchido;
  return (
    <Campo
      rotulo={
        <>
          {c.rotulo}
          {c.opcional && <span className="font-normal text-tinta-3"> (opcional)</span>}
        </>
      }
      dica={jaTem ? "Guardada. Deixe vazio para manter." : c.dica}
    >
      <input
        name={c.id}
        type={c.secreto ? "password" : c.tipo === "url" ? "url" : "text"}
        className={`campo ${c.secreto ? "num" : ""}`}
        defaultValue={c.secreto ? "" : (guardado?.mostra ?? "")}
        placeholder={jaTem ? guardado!.mostra : c.exemplo}
        // "new-password": o navegador não coloca aqui a senha que você usa para entrar no Garimpo.
        autoComplete={c.secreto ? "new-password" : "off"}
        autoCapitalize="none"
        spellCheck={false}
        list={c.sugestoes ? sugestoes : undefined}
      />
      {c.sugestoes && (
        <datalist id={sugestoes}>
          {c.sugestoes.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      )}
    </Campo>
  );
}
