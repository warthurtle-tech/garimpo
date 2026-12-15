import { revogarChave } from "@/acoes/material";
import { ChaveNova } from "@/components/chave-nova";
import { Confirmar, Copiar } from "@/components/cliente";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { Cabecalho, Linha, quando, Vazio } from "@/components/ui";
import { AREAS, ROTAS } from "@/lib/catalogo-api";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";

export const metadata = { title: "API e chaves" };

const NOME_AREA: Record<string, string> = { negocios: "Negócios", previas: "Prévias", "lista-negra": "Lista negra", cobrancas: "Cobranças", ia: "IA e voz", conexoes: "Conexões" };

export default async function Chaves() {
  const [chaves, base] = await Promise.all([db.chaveApi.findMany({ orderBy: [{ ativa: "desc" }, { criadoEm: "desc" }] }), enderecoPublico()]);
  const pedido = `Você opera a prospecção pelo sistema em ${base}.\n1. Leia GET ${base}/api/v1 (o mapa da API) e GET ${base}/api/v1/skills?conteudo=1.\n2. Siga a skill 00-operador-garimpo e as de prospecção.\n3. Use sempre o header Authorization: Bearer <CHAVE>.`;
  const teste = `curl ${base}/api/v1 -H "Authorization: Bearer gar_..."`;
  const areas = [...new Set(ROTAS.map((r) => r.area))];
  return (
    <div className="max-w-[720px]">
      <Cabecalho
        titulo="API e chaves"
        sub="Para outro programa usar o Garimpo: o montador de sites, o n8n ou um agente como o Claude Code. Uma chave para cada um."
        acoes={
          <Gaveta rotulo="Criar chave" titulo="Criar chave" descricao="Ela aparece uma vez só.">
            <ChaveNova />
          </Gaveta>
        }
      />

      {chaves.length ? (
        <ul className="caixa lista">
          {chaves.map((c) => (
            <li key={c.id}>
              <Linha
                titulo={<span className={c.ativa ? "" : "text-tinta-3"}>{c.nome}</span>}
                selo={!c.ativa && <span className="selo">Cancelada</span>}
                texto={
                  <>
                    <span className="num">{c.prefixo}…</span> {c.ultimoUsoEm ? `usada ${quando(c.ultimoUsoEm)}` : "nunca usada"}
                  </>
                }
              >
                {c.ativa && (
                  <form action={revogarChave.bind(null, c.id)}>
                    <Confirmar titulo={`Cancelar a chave de ${c.nome}?`} aviso="O programa que usa esta chave para de funcionar na hora. Não dá para voltar atrás." sim="Cancelar chave">
                      Cancelar
                    </Confirmar>
                  </form>
                )}
              </Linha>
            </li>
          ))}
        </ul>
      ) : (
        <Vazio titulo="Nenhuma chave" texto="Crie uma quando for ligar outro programa ao Garimpo." />
      )}

      <section className="mt-8">
        <h2 className="text-[15px]">Ligar um agente</h2>
        <div className="caixa lista mt-2.5">
          <Trecho titulo="Cole isto no agente" sub="Troque <CHAVE> pela chave criada aqui." texto={pedido} />
          <Trecho titulo="Testar a chave no terminal" sub="Responde com o mapa da API." texto={teste} />
          <Expansivel dentro titulo="O que a API alcança" resumo={`${ROTAS.length} rotas em ${areas.length} áreas.`} acao="Ver">
            <dl className="grid gap-x-4 gap-y-2 text-[14px] sm:grid-cols-[130px_minmax(0,1fr)]">
              {areas.map((a) => (
                <div key={a} className="sm:contents">
                  <dt className="font-medium">{NOME_AREA[a] ?? a.charAt(0).toUpperCase() + a.slice(1)}</dt>
                  <dd className="text-tinta-2">{AREAS[a]}</dd>
                </div>
              ))}
            </dl>
            <a href="/api/v1/openapi.json" target="_blank" className="link mt-4 inline-block text-[14px]">
              Abrir a lista completa (OpenAPI)
            </a>
          </Expansivel>
        </div>
      </section>
    </div>
  );
}

function Trecho({ titulo, sub, texto }: { titulo: string; sub: string; texto: string }) {
  return (
    <div className="px-4 py-3.5 sm:px-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[15px] font-medium">{titulo}</p>
          <p className="text-[13px] text-tinta-3">{sub}</p>
        </div>
        <Copiar texto={texto} />
      </div>
      <pre className="codigo mt-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{texto}</pre>
    </div>
  );
}
