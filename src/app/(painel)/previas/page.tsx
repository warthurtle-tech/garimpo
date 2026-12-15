import Link from "next/link";

import { AcoesPrevia } from "@/components/acoes-previa";
import { BuscaViva } from "@/components/busca-viva";
import { Cabecalho, quando, Vazio } from "@/components/ui";
import { configPages } from "@/lib/cloudflare-pages";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { garantirModelosProntos } from "@/lib/semente";
import { SLUG_MODELO_IA } from "@/lib/sites/gerar";
import { situacaoPrevia } from "@/lib/situacao";
import { semAcento } from "@/lib/texto";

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
              <Link href="/previas/modelos/novo" className="btn btn-acao max-sm:order-last">
                Importar modelo
              </Link>
            )}
            <nav className="segmento" aria-label="O que mostrar">
              <Link href="/previas" aria-current={modelos ? undefined : "page"}>
                Prévias
              </Link>
              <Link href="/previas?ver=modelos" aria-current={modelos ? "page" : undefined}>
                Modelos
              </Link>
            </nav>
          </>
        }
      />
      {modelos ? <Modelos /> : <Lista {...p} />}
    </>
  );
}

async function Lista({ f = "", q = "", n }: Busca) {
  const agora = new Date();
  // Só o que os filtros precisam; o resto vem depois, para as que aparecem.
  const todas = await db.previa.findMany({ orderBy: { criadoEm: "desc" }, select: { id: true, status: true, aConferir: true, expiraEm: true, negocio: { select: { nome: true } } } });
  if (!todas.length)
    return (
      <Vazio
        titulo="Nenhuma prévia ainda"
        texto="A prévia é o site de teste que você mostra ao cliente. Ela nasce dentro da ficha de um negócio da esteira."
        acao={
          <Link href="/esteira" className="btn btn-acao">
            Abrir a esteira
          </Link>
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <nav className="abas -mx-1 max-w-full px-1" aria-label="Filtrar prévias">
          {FILTROS.filter((x) => !x.id || x.id === f || contas.get(x.id)).map((x) => (
            <Link key={x.id} href={link({ f: x.id })} scroll={false} aria-current={x.id === f ? "page" : undefined}>
              {x.nome} <span className="num text-tinta-3">{contas.get(x.id) ?? 0}</span>
            </Link>
          ))}
        </nav>
        <BuscaViva rotulo="Buscar negócio" className="w-full sm:w-[240px]" />
      </div>
      {previas.length ? (
        <ul className="caixa lista">
          {previas.map((x) => {
            const s = situacaoPrevia(x, agora);
            return (
              <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(0,1fr)_110px_232px]">
                <Link href={`/negocios/${x.negocio.id}#sites`} className="toque truncate text-[15px] font-medium hover:underline">
                  {x.negocio.nome}
                </Link>
                <span className={`selo lg:row-span-2 lg:justify-self-start ${s.classe}`}>{s.texto}</span>
                <p className="text-[13px] text-tinta-3 max-lg:order-1 max-lg:col-span-2 lg:row-start-2">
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
                <div className="max-lg:order-2 max-lg:col-span-2 max-lg:mt-2.5 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:justify-self-end">
                  <AcoesPrevia
                    p={{ id: x.id, slug: x.slug, link: x.linkPublico || `${base}/p/${x.slug}`, nome: x.negocio.nome, status: x.status, aprovar: x.aConferir, vencida: x.expiraEm < agora, publicada: !!x.linkPublico }}
                    pages={!!pages}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio
          titulo={procura ? `Nenhuma prévia de "${q.trim()}"` : f === "aprovar" ? "Nada para aprovar" : "Nenhuma prévia com este filtro"}
          texto={!procura && f === "aprovar" ? "Quando a IA terminar um site, ele aparece aqui para você conferir." : undefined}
          acao={
            <Link href="/previas" className="btn btn-linha">
              Ver todas
            </Link>
          }
        />
      )}
      {achadas.length > previas.length && (
        <div className="mt-4 text-center">
          <Link href={link({ n: String(limite + POR_VEZ) })} scroll={false} className="btn btn-linha">
            Mostrar mais
          </Link>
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
          <Link href="/previas/modelos/novo" className="btn btn-acao">
            Importar modelo
          </Link>
        }
      />
    );
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {modelos.map((m) => (
        <li key={m.id} className="caixa relative overflow-hidden transition-[border-color] duration-[120ms] hover:border-linha-forte has-focus-visible:border-linha-forte">
          <div className={`miniatura border-b border-linha ${m.ativo ? "" : "opacity-50"}`}>
            <iframe src={`/ver-modelo/${m.id}`} title={`Miniatura de ${m.nome}`} sandbox="" loading="lazy" tabIndex={-1} />
          </div>
          <div className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <Link href={`/previas/modelos/${m.id}`} className="block text-[15px] font-medium [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-[11px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-foco">
                {m.nome}
              </Link>
              <p className="text-[13px] text-tinta-3">{m._count.previas ? `Usado em ${m._count.previas === 1 ? "1 prévia" : `${m._count.previas} prévias`}` : "Ainda não usado"}</p>
            </div>
            {!m.ativo && <span className="selo">Desligado</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}
