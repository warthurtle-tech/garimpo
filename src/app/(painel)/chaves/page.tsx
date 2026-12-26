import { revogarChave } from "@/acoes/material";
import { Cabecalho, Linha, Lista, quando, Secao, Vazio } from "@/components/blocos";
import { ChaveNova } from "@/components/chave-nova";
import { Confirmar, Copiar } from "@/components/cliente";
import { Codigo } from "@/components/codigo";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { Badge } from "@/components/ui/badge";
import { ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { AREAS, ROTAS } from "@/lib/catalogo-api";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";
import { cn } from "@/lib/utils";

export const metadata = { title: "API e chaves" };

const NOME_AREA: Record<string, string> = { negocios: "Negócios", previas: "Prévias", "lista-negra": "Lista negra", cobrancas: "Cobranças", ia: "IA e voz", conexoes: "Conexões" };

export default async function Chaves() {
  await exigirUsuario();
  const [chaves, base] = await Promise.all([db.chaveApi.findMany({ orderBy: [{ ativa: "desc" }, { criadoEm: "desc" }] }), enderecoPublico()]);
  const pedido = `Você opera a prospecção pelo sistema em ${base}.\n1. Leia GET ${base}/api/v1 (o mapa da API) e GET ${base}/api/v1/skills?conteudo=1.\n2. Siga a skill 00-operador-garimpo e as de prospecção.\n3. Use sempre o header Authorization: Bearer <CHAVE>.`;
  const teste = `curl ${base}/api/v1 -H "Authorization: Bearer gar_..."`;
  const areas = [...new Set(ROTAS.map((r) => r.area))];
  return (
    <div className="max-w-180">
      <Cabecalho
        titulo="API e chaves"
        sub="Para outro programa usar o Garimpo: o montador de sites, o n8n ou um agente como o Claude Code. Uma chave para cada um."
        acoes={
          <Gaveta rotulo="Criar chave" titulo="Criar chave" descricao="Ela aparece uma vez só.">
            <ChaveNova />
          </Gaveta>
        }
      />

      <div className="flex flex-col gap-8">
        {chaves.length ? (
          <Lista>
            {chaves.map((c) => (
              <Linha
                key={c.id}
                titulo={<span className={cn(!c.ativa && "text-muted-foreground")}>{c.nome}</span>}
                selo={!c.ativa && <Badge variant="secondary">Cancelada</Badge>}
                texto={`${c.prefixo}… ${c.ultimoUsoEm ? `usada ${quando(c.ultimoUsoEm)}` : "nunca usada"}`}
              >
                {c.ativa && (
                  <Confirmar acao={revogarChave.bind(null, c.id)} titulo={`Cancelar a chave de ${c.nome}?`} aviso="O programa que usa esta chave para de funcionar na hora. Não dá para voltar atrás." sim="Cancelar chave" variant="outline">
                    Cancelar
                  </Confirmar>
                )}
              </Linha>
            ))}
          </Lista>
        ) : (
          <Vazio titulo="Nenhuma chave" texto="Crie uma quando for ligar outro programa ao Garimpo." />
        )}

        <Secao titulo="Ligar um agente">
          <Lista>
            <Trecho titulo="Cole isto no agente" sub="Troque <CHAVE> pela chave criada aqui." texto={pedido} />
            <Trecho titulo="Testar a chave no terminal" sub="Responde com o mapa da API." texto={teste} />
            <Expansivel dentro titulo="O que a API alcança" resumo={`${ROTAS.length} rotas em ${areas.length} áreas.`} acao="Ver">
              <div className="flex flex-col items-start gap-4">
                <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[--spacing(32)_minmax(0,1fr)]">
                  {areas.map((a) => (
                    <div key={a} className="sm:contents">
                      <dt className="font-medium">{NOME_AREA[a] ?? a.charAt(0).toUpperCase() + a.slice(1)}</dt>
                      <dd className="text-foreground/80">{AREAS[a]}</dd>
                    </div>
                  ))}
                </dl>
                <a href="/api/v1/openapi.json" target="_blank" className="link">
                  Abrir a lista completa (OpenAPI)
                </a>
              </div>
            </Expansivel>
          </Lista>
        </Secao>
      </div>
    </div>
  );
}

function Trecho({ titulo, sub, texto }: { titulo: string; sub: string; texto: string }) {
  return (
    <div role="listitem" className="flex flex-col gap-3 px-4 py-3.5 sm:px-5">
      <div className="flex items-center gap-4">
        <ItemContent>
          <ItemTitle>{titulo}</ItemTitle>
          <ItemDescription>{sub}</ItemDescription>
        </ItemContent>
        <Copiar texto={texto} />
      </div>
      <Codigo quebra>{texto}</Codigo>
    </div>
  );
}
