import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";

import { Barras, BotaoLink, Cabecalho, Caixa, Conta, Linhas, Numeros, quando, Vazio } from "@/components/blocos";
import { MapaCalor } from "@/components/mapa-calor";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { renderizarPrevia } from "@/lib/previas";
import { resumoPorPrevia, tipoDoLink, type ResumoRastreio } from "@/lib/rastreamento";
import { exigirUsuario } from "@/lib/sessao";
import { cn } from "@/lib/utils";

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
  await exigirUsuario();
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
          acao={<BotaoLink href="/previas">Abrir Prévias e modelos</BotaoLink>}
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
        <nav aria-label="Prévias" className={cn("lg:sticky lg:top-5", achada && soNoMonitor)}>
          <Card className="gap-0 py-0 lg:max-h-[calc(100dvh-40px)]">
            <div className="rolagem min-h-0">
              {abertas.length > 0 && <Grupo titulo="Abertas" previas={abertas} resumo={resumo} atual={sel.id} marcar={!!achada} />}
              {fechadas.length > 0 && <Grupo titulo="Ainda não abertas" previas={fechadas} resumo={resumo} atual={sel.id} marcar={!!achada} />}
            </div>
          </Card>
        </nav>

        <div className={cn("flex min-w-0 flex-col gap-5", !achada && soNoMonitor)}>
          <header>
            <BotaoLink href="/rastreamento" variant="ghost" size="sm" className="mb-1 -ml-2.5 text-muted-foreground lg:hidden">
              <ChevronLeftIcon data-icon="inline-start" />
              Todas as prévias
            </BotaoLink>
            <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
              <div className="min-w-0 flex-1 basis-60">
                <h2 className="text-xl leading-8 wrap-anywhere">{sel.negocio.nome}</h2>
                <p className="text-muted-foreground">
                  {r?.visitas
                    ? [contar(r.visitas, "visita", "visitas"), contar(r.cliques, "clique", "cliques"), r.rolagemMedia !== null && `viram ${r.rolagemMedia}% da página`, r.tempoMedio !== null && `${tempo(r.tempoMedio)} em média`].filter(Boolean).join(", ")
                    : "Ninguém abriu ainda"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <BotaoLink href={sel.linkPublico || `${base}/p/${sel.slug}`} novaAba variant="outline">
                  Abrir página
                </BotaoLink>
                <BotaoLink href={`/negocios/${sel.negocio.id}`} variant="outline">
                  Abrir ficha
                </BotaoLink>
              </div>
            </div>
          </header>

          {!r?.visitas ? (
            <Vazio titulo="Nenhuma visita" texto="Mande o link para o cliente. Quando ele abrir, a visita aparece aqui na hora." />
          ) : (
            <>
              <Caixa titulo="Últimas visitas" rente>
                <Linhas>
                  {listaVisitas.map((v, i) => (
                    <Item key={i} variant="row" role="listitem" className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_--spacing(16)]">
                      <span className="first-letter:uppercase">{[quando(v.inicio), APARELHO[v.aparelho ?? ""]].filter(Boolean).join(", ")}</span>
                      {v.contato && (
                        <Badge variant="success" className="justify-self-end sm:order-last">
                          Contato
                        </Badge>
                      )}
                      <span className="text-muted-foreground tabular-nums max-sm:col-span-2">
                        {[tempo(v.tempo), `viu ${v.rolagem ?? 0}% da página`, v.cliques > 0 && contar(v.cliques, "clique", "cliques")].filter(Boolean).join(", ")}
                      </span>
                    </Item>
                  ))}
                </Linhas>
              </Caixa>

              <Caixa titulo="Onde clicaram">
                {topo.length ? (
                  <Barras
                    itens={topo.map((t) => {
                      const tipo = tipoDoLink(t.href);
                      return {
                        chave: `${t.texto}|${t.href}`,
                        nome: (
                          <>
                            {t.texto}
                            {tipo && tipo !== "Link" && !t.texto.toLowerCase().includes(tipo.toLowerCase()) && <span className="text-muted-foreground"> ({tipo})</span>}
                          </>
                        ),
                        dica: t.texto,
                        valor: num(t.n),
                        tamanho: t.n,
                      };
                    })}
                  />
                ) : (
                  <p className="text-muted-foreground">Abriram, mas ainda não clicaram em nada.</p>
                )}
              </Caixa>

              {cliques.length > 0 && (
                <Caixa titulo="Mapa dos cliques">
                  {typeof html === "string" ? (
                    <MapaCalor key={sel.id} html={html} cliques={cliques.map((c) => ({ x: c.x ?? 0, y: c.y ?? 0, largura: c.largura }))} />
                  ) : (
                    <p className="text-muted-foreground">Esta prévia venceu. Os números ficam, mas a página saiu do ar e não dá para mostrar os cliques em cima dela.</p>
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
    <section className="p-1.5 not-first:border-t">
      <h2 className="px-2.5 pt-2 pb-1 text-sm text-muted-foreground">
        {titulo} <Conta>{previas.length}</Conta>
      </h2>
      <ul>
        {previas.map((p) => {
          const r = resumo.get(p.id);
          const aqui = p.id === atual;
          return (
            <li key={p.id}>
              {/* No celular a primeira da lista só fica marcada depois de escolhida. */}
              <Item
                size="sm"
                render={<Link href={`/rastreamento?p=${p.id}`} scroll={false} aria-current={aqui ? "true" : undefined} />}
                className={cn("min-h-11 flex-nowrap py-2", aqui && (marcar ? "bg-accent [a]:hover:bg-accent" : "lg:bg-accent lg:[a]:hover:bg-accent"))}
              >
                <ItemContent>
                  <ItemTitle className="flex-nowrap">
                    <span className="truncate">{p.negocio.nome}</span>
                  </ItemTitle>
                  {!!r?.visitas && (
                    <ItemDescription className="truncate">
                      {contar(r.visitas, "visita", "visitas")}, {quando(r.ultimo)}
                    </ItemDescription>
                  )}
                </ItemContent>
                {!!r?.contatos && (
                  <ItemActions>
                    <Badge variant="success">Contato</Badge>
                  </ItemActions>
                )}
              </Item>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
