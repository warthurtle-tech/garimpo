import Link from "next/link";

import { Abas } from "@/components/abas";
import { AcoesPrevia } from "@/components/acoes-previa";
import { BuscaViva } from "@/components/busca-viva";
import { BotaoLink, Cabecalho, Lista, quando, Vazio } from "@/components/blocos";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Item } from "@/components/ui/item";
import { configPages } from "@/lib/cloudflare-pages";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { garantirModelosProntos } from "@/lib/semente";
import { exigirUsuario } from "@/lib/sessao";
import { SLUG_MODELO_IA } from "@/lib/sites/gerar";
import { situacaoPrevia } from "@/lib/situacao";
import { semAcento } from "@/lib/texto";
import { cn } from "@/lib/utils";

export const metadata = { title: "Prévias e modelos" };

const POR_VEZ = 30;
const FILTROS = [
  { id: "", nome: "Todas" },
  { id: "aprovar", nome: "Para aprovar" },
  { id: "enviadas", nome: "Enviadas" },
  { id: "guardadas", nome: "Não enviadas" },
  { id: "vencidas", nome: "Vencidas" },
  { id: "descartadas", nome: "Descartadas" },
];
type PreviaCurta = { status: string; aConferir: boolean; expiraEm: Date };
/** Em que filtro a prévia cai. As descartadas só aparecem no filtro delas. */
function grupo(p: PreviaCurta, agora: Date) {
  if (p.status === "DESCARTADA") return "descartadas";
  if (p.aConferir) return "aprovar";
  if (p.expiraEm < agora) return "vencidas";
  return p.status === "RASCUNHO" ? "guardadas" : "enviadas";
}

type Busca = { ver?: string; f?: string; q?: string; n?: string };

export default async function Previas({ searchParams }: { searchParams: Promise<Busca> }) {
  await exigirUsuario();
  await garantirModelosProntos();
  const p = await searchParams;
  const modelos = p.ver === "modelos";
  return (
    <>
      <Cabecalho
        titulo="Prévias e modelos"
        acoes={
          <>
            {modelos && (
              <BotaoLink href="/previas/modelos/novo" className="max-sm:order-last">
                Importar modelo
              </BotaoLink>
            )}
            <Abas
              nome="O que mostrar"
              atual={modelos ? "modelos" : "previas"}
              itens={[
                { id: "previas", href: "/previas", rotulo: "Prévias" },
                { id: "modelos", href: "/previas?ver=modelos", rotulo: "Modelos" },
              ]}
            />
          </>
        }
      />
      {modelos ? <Modelos /> : <ListaPrevias {...p} />}
    </>
  );
}

async function ListaPrevias({ f = "", q = "", n }: Busca) {
  const agora = new Date();
  // Só o que os filtros precisam; o resto vem depois, para as que aparecem.
  const todas = await db.previa.findMany({ orderBy: { criadoEm: "desc" }, select: { id: true, status: true, aConferir: true, expiraEm: true, negocio: { select: { nome: true } } } });
  if (!todas.length)
    return (
      <Vazio
        titulo="Nenhuma prévia ainda"
        texto="A prévia é o site de teste que você mostra ao cliente. Ela nasce dentro da ficha de um negócio da esteira."
        acao={
          <BotaoLink href="/esteira">Abrir a esteira</BotaoLink>
        }
      />
    );

  const contas = new Map<string, number>();
  for (const x of todas) contas.set(grupo(x, agora), (contas.get(grupo(x, agora)) ?? 0) + 1);
  contas.set("", todas.length - (contas.get("descartadas") ?? 0));
  const procura = semAcento(q.trim());
  const achadas = todas.filter((x) => (f ? grupo(x, agora) === f : x.status !== "DESCARTADA") && (!procura || semAcento(x.negocio.nome).includes(procura)));
  const limite = Math.max(POR_VEZ, Number(n) || 0);
  const ids = achadas.slice(0, limite).map((x) => x.id);

  const [previas, base, pages] = await Promise.all([
    db.previa.findMany({ where: { id: { in: ids } }, orderBy: { criadoEm: "desc" }, omit: { html: true }, include: { negocio: { select: { id: true, nome: true } }, modelo: { select: { nome: true } } } }),
    enderecoPublico(),
    configPages(),
  ]);
  const link = (muda: Busca) => {
    const s = new URLSearchParams();
    for (const [k, v] of Object.entries({ f, q, ...muda })) if (v) s.set(k, v);
    return s.size ? `/previas?${s}` : "/previas";
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Abas
          nome="Filtrar prévias"
          variante="linha"
          atual={f}
          itens={FILTROS.filter((x) => !x.id || x.id === f || contas.get(x.id)).map((x) => ({ id: x.id, href: link({ f: x.id }), rotulo: x.nome, conta: contas.get(x.id) ?? 0 }))}
        />
        <BuscaViva rotulo="Buscar negócio" className="w-full sm:w-60" />
      </div>
      {previas.length ? (
        <Lista>
          {previas.map((x) => {
            const s = situacaoPrevia(x, agora);
            return (
              <Item key={x.id} variant="row" role="listitem" className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 lg:grid-cols-[minmax(0,1fr)_110px_232px]">
                <Link href={`/negocios/${x.negocio.id}#sites`} className="truncate font-medium underline-offset-4 hover:underline pointer-coarse:-my-2 pointer-coarse:py-2">
                  {x.negocio.nome}
                </Link>
                <Badge variant={s.tom} className="lg:row-span-2 lg:justify-self-start">
                  {s.texto}
                </Badge>
                <p className="text-muted-foreground max-lg:order-1 max-lg:col-span-2 lg:row-start-2">
                  {[x.ia ? `Feita pelo ${x.ia}` : x.modelo.nome, quando(x.criadoEm)].join(" · ")}
                  {x.visitas > 0 && (
                    <>
                      {" · "}
                      <Link href={`/rastreamento?p=${x.id}`} className="link">
                        {x.visitas === 1 ? "1 visita" : `${x.visitas.toLocaleString("pt-BR")} visitas`}
                      </Link>
                    </>
                  )}
                </p>
                <div className="max-lg:order-2 max-lg:col-span-2 max-lg:mt-2 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:justify-self-end">
                  <AcoesPrevia
                    p={{ id: x.id, slug: x.slug, link: x.linkPublico || `${base}/p/${x.slug}`, nome: x.negocio.nome, status: x.status, aprovar: x.aConferir, vencida: x.expiraEm < agora, publicada: !!x.linkPublico }}
                    pages={!!pages}
                  />
                </div>
              </Item>
            );
          })}
        </Lista>
      ) : (
        <Vazio
          titulo={procura ? `Nenhuma prévia de "${q.trim()}"` : f === "aprovar" ? "Nada para aprovar" : "Nenhuma prévia com este filtro"}
          texto={!procura && f === "aprovar" ? "Quando a IA terminar um site, ele aparece aqui para você conferir." : undefined}
          acao={
            <BotaoLink href="/previas" variant="outline">
              Ver todas
            </BotaoLink>
          }
        />
      )}
      {achadas.length > previas.length && (
        <div className="mt-4 text-center">
          <BotaoLink href={link({ n: String(limite + POR_VEZ) })} scroll={false} variant="outline">
            Mostrar mais
          </BotaoLink>
        </div>
      )}
    </>
  );
}

async function Modelos() {
  const modelos = await db.modelo.findMany({ where: { slug: { not: SLUG_MODELO_IA } }, orderBy: [{ ativo: "desc" }, { atualizadoEm: "desc" }], select: { id: true, nome: true, ativo: true, _count: { select: { previas: true } } } });
  if (!modelos.length)
    return (
      <Vazio
        titulo="Nenhum modelo ainda"
        texto="Um modelo é uma página pronta que troca o nome, o telefone e o endereço sozinha para cada cliente. Traga o arquivo .html de um site que você já fez."
        acao={
          <BotaoLink href="/previas/modelos/novo">Importar modelo</BotaoLink>
        }
      />
    );
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {modelos.map((m) => (
        <li key={m.id}>
          <Card size="sm" className="relative h-full gap-0 py-0 transition-colors hover:border-input has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
            <div className={cn("miniatura border-b", !m.ativo && "opacity-50")}>
              <iframe src={`/ver-modelo/${m.id}`} title={`Miniatura de ${m.nome}`} sandbox="" loading="lazy" tabIndex={-1} />
            </div>
            <CardHeader className="gap-0 py-3">
              <CardTitle>
                <Link href={`/previas/modelos/${m.id}`} className="outline-none after:absolute after:inset-0">
                  {m.nome}
                </Link>
              </CardTitle>
              <CardDescription>{m._count.previas ? `Usado em ${m._count.previas === 1 ? "1 prévia" : `${m._count.previas} prévias`}` : "Ainda não usado"}</CardDescription>
              {!m.ativo && (
                <CardAction>
                  <Badge variant="secondary">Desligado</Badge>
                </CardAction>
              )}
            </CardHeader>
          </Card>
        </li>
      ))}
    </ul>
  );
}
