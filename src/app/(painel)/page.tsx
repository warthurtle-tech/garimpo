import { SearchIcon } from "lucide-react";
import Link from "next/link";

import { Aviso, BotaoLink, Cabecalho, Caixa, Conta, Linha, Linhas, Numeros, quando, Vazio } from "@/components/blocos";
import { resumoIntegracoes } from "@/lib/config";
import { db } from "@/lib/db";
import { AGENTES, brl, ETAPAS, ganhou, type Etapa } from "@/lib/etapas";
import { numerosDaSemana } from "@/lib/negocios";
import { conversasEsperando } from "@/lib/pendencias";
import { exigirUsuario } from "@/lib/sessao";
import { cn } from "@/lib/utils";

/** Quantas linhas de cada assunto aparecem antes de virar "mais N". */
const POR_ASSUNTO = 4;

type Pendencia = { chave: string; nome: string; texto: string; em: Date | null; href: string; botao: string };

export const metadata = { title: "Visão geral" };

export default async function VisaoGeral() {
  await exigirUsuario();
  const aberta = { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: new Date() } };
  const [semana, resumo, porEtapa, esperando, paraAprovar, prontas, qtdProntas, paraMontar, qtdMontar, aReceber, feed, total] = await Promise.all([
    numerosDaSemana(),
    resumoIntegracoes(),
    db.negocio.groupBy({ by: ["etapa"], _count: { _all: true } }),
    conversasEsperando(),
    db.previa.findMany({ where: { aConferir: true, status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "asc" }, select: { id: true, ia: true, criadoEm: true, negocio: { select: { id: true, nome: true } } } }),
    db.negocio.findMany({ where: { etapa: "PREVIA_PRONTA", conversaPausada: false }, orderBy: { etapaEm: "asc" }, take: POR_ASSUNTO, select: { id: true, nome: true, etapaEm: true } }),
    db.negocio.count({ where: { etapa: "PREVIA_PRONTA", conversaPausada: false } }),
    db.negocio.findMany({ where: { etapa: "BRIEFING", previas: { none: { status: { not: "DESCARTADA" } } }, OR: [{ briefing: null }, { briefing: { siteStatus: { notIn: ["na_fila", "gerando"] } } }] }, orderBy: { etapaEm: "asc" }, take: POR_ASSUNTO, select: { id: true, nome: true, etapaEm: true, briefing: { select: { siteStatus: true } } } }),
    db.negocio.count({ where: { etapa: "BRIEFING", previas: { none: { status: { not: "DESCARTADA" } } }, OR: [{ briefing: null }, { briefing: { siteStatus: { notIn: ["na_fila", "gerando"] } } }] } }),
    db.cobranca.aggregate({ where: aberta, _sum: { valor: true }, _count: { _all: true } }),
    db.evento.findMany({ orderBy: { criadoEm: "desc" }, take: 80, include: { negocio: { select: { id: true, nome: true } } } }),
    db.negocio.count(),
  ]);

  const conta = Object.fromEntries(porEtapa.map((e) => [e.etapa, e._count._all])) as Partial<Record<Etapa, number>>;
  const etapas = ETAPAS.filter((e) => e.id !== "DESCARTADO");
  const naEsteira = etapas.filter((e) => !ganhou(e.id)).reduce((t, e) => t + (conta[e.id] ?? 0), 0);
  const { atual, anterior } = semana;
  // Um por negócio: o mais recente conta a história, os de antes estão na ficha dele.
  const ultimos = [...new Map([...feed].reverse().map((e) => [e.negocioId, e])).values()].sort((a, b) => +b.criadoEm - +a.criadoEm).slice(0, 8);
  // Duas IAs podem montar o site do mesmo negócio: uma linha só.
  // Sem Map.groupBy: ele só existe a partir do Node 21, e o projeto aceita o 20
  const porNegocio = new Map<string, typeof paraAprovar>();
  for (const p of paraAprovar) porNegocio.set(p.negocio.id, [...(porNegocio.get(p.negocio.id) ?? []), p]);
  const sites = [...porNegocio.values()];

  const pendencias: Pendencia[] = [
    ...esperando.slice(0, POR_ASSUNTO).map((c) => ({
      chave: `c-${c.negocioId}`,
      nome: c.nome,
      texto: c.rascunho ? "Resposta escrita pela IA, falta você enviar" : c.texto,
      em: c.em,
      href: `/conversas?n=${c.negocioId}`,
      botao: "Responder",
    })),
    ...sites.slice(0, POR_ASSUNTO).map(([p, ...outros]) => ({
      chave: `a-${p.id}`,
      nome: p.negocio.nome,
      texto: outros.length ? `${outros.length + 1} sites prontos, falta escolher um` : p.ia ? `Site feito pelo ${p.ia}, falta aprovar` : "Site pronto, falta aprovar",
      em: p.criadoEm,
      href: `/negocios/${p.negocio.id}#sites`,
      botao: "Conferir",
    })),
    ...prontas.map((n) => ({ chave: `p-${n.id}`, nome: n.nome, texto: "Prévia pronta, falta enviar", em: n.etapaEm, href: `/conversas?n=${n.id}`, botao: "Enviar" })),
    ...paraMontar.map((n) => ({
      chave: `m-${n.id}`,
      nome: n.nome,
      texto: n.briefing?.siteStatus === "erro" ? "A IA não conseguiu montar o site" : "Briefing recebido, falta montar a prévia",
      em: n.etapaEm,
      href: `/negocios/${n.id}#briefing`,
      botao: "Montar",
    })),
  ];
  const restam = [
    { n: esperando.length - POR_ASSUNTO, texto: "conversas", href: "/conversas" },
    { n: sites.length - POR_ASSUNTO, texto: "sites para aprovar", href: "/previas?f=aprovar" },
    { n: qtdProntas - POR_ASSUNTO, texto: "prévias para enviar", href: "/esteira" },
    { n: qtdMontar - POR_ASSUNTO, texto: "briefings para montar", href: "/esteira" },
  ].filter((r) => r.n > 0);
  const qtd = esperando.length + sites.length + qtdProntas + qtdMontar;

  const buscar = (
    <BotaoLink href="/rastro">
      <SearchIcon data-icon="inline-start" />
      Buscar negócios
    </BotaoLink>
  );

  return (
    <>
      <Cabecalho titulo="Visão geral" acoes={total ? buscar : undefined} />

      {!resumo.whatsapp?.ativo && (
        <Aviso tipo="alerta" className="mb-6">
          O WhatsApp está desligado: nada entra nem sai. <Link href="/conexoes?g=whatsapp">Ligar o WhatsApp</Link>
        </Aviso>
      )}

      {!total ? (
        <Vazio titulo="Nenhum negócio ainda" texto="Procure empresas por ramo e cidade. As que você escolher entram na esteira." acao={buscar} />
      ) : (
        <div className="flex flex-col gap-6">
          <Caixa rente titulo={<>Precisa de você {qtd > 0 && <Conta>{qtd}</Conta>}</>}>
            {pendencias.length ? (
              <Linhas>
                {pendencias.map((p) => (
                  <Linha key={p.chave} curta titulo={p.nome} texto={p.texto}>
                    {p.em && <span className="text-muted-foreground tabular-nums max-sm:hidden">{quando(p.em)}</span>}
                    <BotaoLink href={p.href} variant="outline" size="sm" className="min-w-24" aria-label={`${p.botao}: ${p.nome}`}>
                      {p.botao}
                    </BotaoLink>
                  </Linha>
                ))}
                {restam.length > 0 && (
                  <div role="listitem" className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                    {restam.map((r) => (
                      <Link key={r.texto} href={r.href} className="link pointer-coarse:py-2">
                        Mais {r.n} {r.texto}
                      </Link>
                    ))}
                  </div>
                )}
              </Linhas>
            ) : (
              <Vazio dentro titulo="Tudo em dia" texto="Nenhuma conversa esperando, nenhum site para aprovar e nenhuma prévia parada." />
            )}
          </Caixa>

          <Numeros
            itens={[
              { rotulo: "Na esteira", valor: naEsteira, apoio: atual.encontrados === 1 ? "1 novo na semana" : `${atual.encontrados} novos na semana`, href: "/esteira" },
              { rotulo: "Responderam na semana", valor: atual.responderam, apoio: `Semana anterior: ${anterior.responderam}`, href: "/conversas" },
              { rotulo: "A receber", valor: brl(aReceber._sum.valor ?? 0), apoio: aReceber._count._all === 1 ? "1 cobrança aberta" : `${aReceber._count._all} cobranças abertas`, href: "/cobrancas" },
              { rotulo: "Fechado na semana", valor: brl(atual.receita), apoio: `Semana anterior: ${brl(anterior.receita)}`, href: "/cobrancas" },
            ]}
          />

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <Caixa titulo="Esteira" rente>
              <ul className="py-1.5">
                {etapas.map((e) => {
                  const v = conta[e.id] ?? 0;
                  return (
                    <li key={e.id}>
                      <Link
                        href={`/esteira#${e.id}`}
                        className={cn(
                          "flex min-h-9 items-center justify-between gap-3 px-4 transition-colors hover:bg-muted focus-visible:-outline-offset-2 sm:px-5 pointer-coarse:min-h-11",
                          !v && "text-muted-foreground",
                        )}
                      >
                        {e.nome}
                        <span className={cn("tabular-nums", v && "font-medium")}>{v}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Caixa>

            <Caixa titulo="Últimos acontecimentos" rente>
              {ultimos.length ? (
                <Linhas>
                  {ultimos.map((e) => (
                    <Linha key={e.id} curta href={`/negocios/${e.negocio.id}`} titulo={e.negocio.nome} texto={`${autor(e)}: ${e.midia === "audio" ? (e.transcricao ?? "mensagem de voz") : e.texto}`}>
                      <span className="text-muted-foreground tabular-nums">{quando(e.criadoEm)}</span>
                    </Linha>
                  ))}
                </Linhas>
              ) : (
                <Vazio dentro titulo="Nada aconteceu ainda" texto="O que você, o bot e os clientes fizerem aparece aqui." />
              )}
            </Caixa>
          </div>
        </div>
      )}
    </>
  );
}

/** Quem fez: numa resposta recebida foi o cliente, não o sistema. */
function autor(e: { tipo: string; agente: string; agenteNome: string | null }) {
  return e.tipo === "RESPOSTA_RECEBIDA" ? "Cliente" : (e.agenteNome ?? AGENTES[e.agente] ?? e.agente);
}
