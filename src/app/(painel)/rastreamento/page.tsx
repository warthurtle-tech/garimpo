import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { MapaCalor } from "@/components/mapa-calor";
import { Cabecalho, Caixa, Numeros, quando, Vazio } from "@/components/ui";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { renderizarPrevia } from "@/lib/previas";
import { resumoPorPrevia, tipoDoLink, type ResumoRastreio } from "@/lib/rastreamento";

export const metadata = { title: "Visitas" };

const num = (n: number) => n.toLocaleString("pt-BR");
const contar = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;
const ehContato = (tipo: string | null) => tipo === "WhatsApp" || tipo === "Telefone" || tipo === "E-mail";
const APARELHO: Record<string, string> = { celular: "no celular", tablet: "no tablet", computador: "no computador" };

/** "53 s", "1 min 20 s" */
function tempo(s: number | null | undefined) {
  if (s === null || s === undefined) return null;
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
}

export default async function Visitas({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p: escolhida } = await searchParams;
  const previas = await db.previa.findMany({
    where: { status: { not: "DESCARTADA" } },
    orderBy: { criadoEm: "desc" },
    take: 200,
    select: { id: true, slug: true, status: true, expiraEm: true, linkPublico: true, criadoEm: true, negocio: { select: { id: true, nome: true, cidade: true } } },
  });
  const titulo = <Cabecalho titulo="Visitas" sub="Quem abriu cada prévia e onde clicou. As suas visitas não contam." />;
  if (!previas.length)
    return (
      <>
        {titulo}
        <Vazio
          titulo="Nenhuma prévia ainda"
          texto="Quando você mandar uma prévia e a pessoa abrir, a visita aparece aqui."
          acao={
            <Link href="/previas" className="btn btn-acao">
              Abrir Prévias e modelos
            </Link>
          }
        />
      </>
    );

  const resumo = await resumoPorPrevia(previas.map((p) => p.id));
  // As mais quentes primeiro: quem foi para o contato, depois quem clicou, depois a aberta há menos tempo.
  const ordem = [...previas].sort((a, b) => {
    const ra = resumo.get(a.id);
    const rb = resumo.get(b.id);
    return (rb?.contatos ?? 0) - (ra?.contatos ?? 0) || (rb?.cliques ?? 0) - (ra?.cliques ?? 0) || (rb?.ultimo?.getTime() ?? 0) - (ra?.ultimo?.getTime() ?? 0) || b.criadoEm.getTime() - a.criadoEm.getTime();
  });
  const abertas = ordem.filter((p) => resumo.get(p.id)?.visitas);
  const fechadas = ordem.filter((p) => !resumo.get(p.id)?.visitas);
  const achada = ordem.find((p) => p.id === escolhida);
  const sel = achada ?? ordem[0];

  const total = [...resumo.values()].reduce((t, r) => ({ visitas: t.visitas + r.visitas, cliques: t.cliques + r.cliques, contatos: t.contatos + r.contatos }), { visitas: 0, cliques: 0, contatos: 0 });
  const tempos = [...resumo.values()].filter((r) => r.tempoMedio !== null);
  const tempoGeral = tempos.length ? Math.round(tempos.reduce((t, r) => t + (r.tempoMedio ?? 0), 0) / tempos.length) : null;

  const [cliques, eventos, html, base] = await Promise.all([
    db.eventoPrevia.findMany({ where: { previaId: sel.id, tipo: "CLIQUE" }, orderBy: { criadoEm: "desc" }, take: 3000, select: { x: true, y: true, largura: true, alvo: true, href: true } }),
    db.eventoPrevia.findMany({ where: { previaId: sel.id }, orderBy: { criadoEm: "desc" }, take: 600, select: { sessao: true, tipo: true, valor: true, aparelho: true, origem: true, criadoEm: true, href: true } }),
    renderizarPrevia(sel.slug, false),
    enderecoPublico(),
  ]);

  // Onde clicaram (agrupado pelo texto/link).
  const alvos = new Map<string, { texto: string; href: string | null; n: number }>();
  for (const c of cliques) {
    const chave = `${c.alvo ?? ""}|${c.href ?? ""}`;
    const a = alvos.get(chave) ?? { texto: c.alvo || "Fora de qualquer botão", href: c.href, n: 0 };
    a.n++;
    alvos.set(chave, a);
  }
  const topo = [...alvos.values()].sort((a, b) => b.n - a.n).slice(0, 8);
  const maxAlvo = Math.max(1, ...topo.map((t) => t.n));

  // Cada visita (sessão) numa linha.
  const visitas = new Map<string, { inicio: Date; aparelho: string | null; tempo: number | null; rolagem: number | null; cliques: number; contato: boolean }>();
  for (const e of [...eventos].reverse()) {
    const v = visitas.get(e.sessao) ?? { inicio: e.criadoEm, aparelho: e.aparelho, tempo: null, rolagem: null, cliques: 0, contato: false };
    if (e.tipo === "SAIU") v.tempo = e.valor;
    if (e.tipo === "ROLAGEM") v.rolagem = e.valor;
    if (e.tipo === "CLIQUE") {
      v.cliques++;
      if (ehContato(tipoDoLink(e.href))) v.contato = true;
    }
    visitas.set(e.sessao, v);
  }
  const listaVisitas = [...visitas.values()].sort((a, b) => b.inicio.getTime() - a.inicio.getTime()).slice(0, 12);
  const r = resumo.get(sel.id);

  // Celular: a lista ou a prévia escolhida, uma de cada vez.
  const soNoMonitor = "max-lg:hidden";
  return (
    <>
      <div className={achada ? soNoMonitor : ""}>
        {titulo}
        <Numeros
          className="mb-5"
          itens={[
            { rotulo: "Visitas", valor: num(total.visitas), apoio: `${abertas.length} de ${contar(previas.length, "prévia aberta", "prévias abertas")}` },
            { rotulo: "Cliques", valor: num(total.cliques), apoio: total.visitas ? `${(total.cliques / total.visitas).toFixed(1).replace(".", ",")} por visita` : undefined },
            { rotulo: "Cliques no contato", valor: num(total.contatos), apoio: "WhatsApp, telefone ou e-mail" },
            { rotulo: "Tempo por visita", valor: tempo(tempoGeral) ?? "Sem visitas", apoio: tempoGeral === null ? undefined : "em média" },
          ]}
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
        <nav aria-label="Prévias" className={`caixa flex-col lg:sticky lg:top-5 lg:flex lg:max-h-[calc(100dvh-40px)] ${achada ? soNoMonitor : "flex"}`}>
          <div className="min-h-0 overflow-y-auto">
            {abertas.length > 0 && <Grupo titulo="Abertas" previas={abertas} resumo={resumo} atual={sel.id} marcar={!!achada} />}
            {fechadas.length > 0 && <Grupo titulo="Ainda não abertas" previas={fechadas} resumo={resumo} atual={sel.id} marcar={!!achada} />}
          </div>
        </nav>

        <div className={`min-w-0 space-y-5 ${achada ? "" : soNoMonitor}`}>
          <header>
            <Link href="/rastreamento" className="-ml-1 mb-1 inline-flex h-9 items-center gap-1 text-[14px] text-tinta-3 hover:text-tinta lg:hidden">
              <ChevronLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden /> Todas as prévias
            </Link>
            <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
              <div className="min-w-0 flex-1 basis-[240px]">
                <h2 className="text-[20px] leading-8 [overflow-wrap:anywhere]">{sel.negocio.nome}</h2>
                <p className="text-[14px] text-tinta-3">
                  {r?.visitas
                    ? [contar(r.visitas, "visita", "visitas"), contar(r.cliques, "clique", "cliques"), r.rolagemMedia !== null && `viram ${r.rolagemMedia}% da página`, r.tempoMedio !== null && `${tempo(r.tempoMedio)} em média`].filter(Boolean).join(", ")
                    : "Ninguém abriu ainda"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={sel.linkPublico || `${base}/p/${sel.slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-linha">
                  Abrir página
                </a>
                <Link href={`/negocios/${sel.negocio.id}`} className="btn btn-linha">
                  Abrir ficha
                </Link>
              </div>
            </div>
          </header>

          {!r?.visitas ? (
            <Vazio titulo="Nenhuma visita" texto="Mande o link para o cliente. Quando ele abrir, a visita aparece aqui na hora." />
          ) : (
            <>
              <Caixa titulo="Últimas visitas" corpo="">
                <ol className="lista">
                  {listaVisitas.map((v, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-0.5 px-4 py-3 text-[14px] sm:px-5">
                      <span className="min-w-0 flex-1 first-letter:uppercase sm:max-w-[200px]">{[quando(v.inicio), APARELHO[v.aparelho ?? ""]].filter(Boolean).join(", ")}</span>
                      {v.contato && <span className="selo selo-ok sm:order-last">Contato</span>}
                      <span className="num w-full text-[13px] text-tinta-3 sm:w-auto sm:flex-1">
                        {[tempo(v.tempo), `viu ${v.rolagem ?? 0}% da página`, v.cliques > 0 && contar(v.cliques, "clique", "cliques")].filter(Boolean).join(", ")}
                      </span>
                    </li>
                  ))}
                </ol>
              </Caixa>

              <Caixa titulo="Onde clicaram">
                {topo.length ? (
                  <ul className="space-y-3">
                    {topo.map((t) => {
                      const tipo = tipoDoLink(t.href);
                      return (
                        <li key={`${t.texto}|${t.href}`} className="text-[14px]">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0 truncate" title={t.texto}>
                              {t.texto}
                              {tipo && tipo !== "Link" && !t.texto.toLowerCase().includes(tipo.toLowerCase()) && <span className="text-tinta-3"> ({tipo})</span>}
                            </span>
                            <span className="num shrink-0 text-tinta-2">{num(t.n)}</span>
                          </div>
                          <span className="mt-1.5 block h-1 rounded-full bg-info/60" style={{ width: `${Math.max(2, (t.n / maxAlvo) * 100)}%` }} aria-hidden />
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[14px] text-tinta-3">Abriram, mas ainda não clicaram em nada.</p>
                )}
              </Caixa>

              {cliques.length > 0 && (
                <Caixa titulo="Mapa dos cliques">
                  {typeof html === "string" ? (
                    <MapaCalor key={sel.id} html={html} cliques={cliques.map((c) => ({ x: c.x ?? 0, y: c.y ?? 0, largura: c.largura }))} />
                  ) : (
                    <p className="text-[14px] text-tinta-3">Esta prévia venceu. Os números ficam, mas a página saiu do ar e não dá para mostrar os cliques em cima dela.</p>
                  )}
                </Caixa>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

type PreviaDaLista = { id: string; negocio: { nome: string } };

function Grupo({ titulo, previas, resumo, atual, marcar }: { titulo: string; previas: PreviaDaLista[]; resumo: Map<string, ResumoRastreio>; atual: string; marcar: boolean }) {
  return (
    <section>
      <h2 className="rotulo px-4 pb-1 pt-4">
        {titulo} <span className="num font-normal">{previas.length}</span>
      </h2>
      <ul className="pb-2">
        {previas.map((p) => {
          const r = resumo.get(p.id);
          const aqui = p.id === atual;
          return (
            <li key={p.id}>
              {/* No celular a primeira da lista só fica marcada depois de escolhida. */}
              <Link
                href={`/rastreamento?p=${p.id}`}
                scroll={false}
                aria-current={aqui ? "true" : undefined}
                className={`flex min-h-11 items-center justify-between gap-3 px-4 py-2 focus-visible:outline-offset-[-2px] ${aqui ? (marcar ? "bg-realce" : "linha-clicavel lg:bg-realce") : "linha-clicavel"}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-medium">{p.negocio.nome}</span>
                  {r?.visitas ? (
                    <span className="block truncate text-[13px] text-tinta-3">
                      {contar(r.visitas, "visita", "visitas")}, {quando(r.ultimo)}
                    </span>
                  ) : null}
                </span>
                {r?.contatos ? <span className="selo selo-ok">Contato</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
