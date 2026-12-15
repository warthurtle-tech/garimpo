import Link from "next/link";

import { Icone, type NomeIcone } from "@/components/icones";
import { Aviso, Cabecalho, Caixa, Numeros, quando, Vazio } from "@/components/ui";
import { resumoIntegracoes } from "@/lib/config";
import { db } from "@/lib/db";
import { AGENTES, brl, ETAPAS, ganhou, type Etapa } from "@/lib/etapas";
import { numerosDaSemana } from "@/lib/negocios";
import { conversasEsperando } from "@/lib/pendencias";

/** Quantas linhas de cada assunto aparecem antes de virar "mais N". */
const POR_ASSUNTO = 4;

type Pendencia = { chave: string; icone: NomeIcone; nome: string; texto: string; em: Date | null; href: string; botao: string };

/** O conteúdo da Visão geral (separado da sessão para dar para testar a tela sozinha). */
export async function PainelVisaoGeral() {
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
  const sites = [...Map.groupBy(paraAprovar, (p) => p.negocio.id).values()];

  const pendencias: Pendencia[] = [
    ...esperando.slice(0, POR_ASSUNTO).map((c) => ({
      chave: `c-${c.negocioId}`,
      icone: "conversas" as const,
      nome: c.nome,
      texto: c.rascunho ? "Resposta escrita pela IA, falta você enviar" : c.texto,
      em: c.em,
      href: `/conversas?n=${c.negocioId}`,
      botao: "Responder",
    })),
    ...sites.slice(0, POR_ASSUNTO).map(([p, ...outros]) => ({
      chave: `a-${p.id}`,
      icone: "previas" as const,
      nome: p.negocio.nome,
      texto: outros.length ? `${outros.length + 1} sites prontos, falta escolher um` : p.ia ? `Site feito pelo ${p.ia}, falta aprovar` : "Site pronto, falta aprovar",
      em: p.criadoEm,
      href: `/negocios/${p.negocio.id}#sites`,
      botao: "Conferir",
    })),
    ...prontas.map((n) => ({ chave: `p-${n.id}`, icone: "enviar" as const, nome: n.nome, texto: "Prévia pronta, falta enviar", em: n.etapaEm, href: `/conversas?n=${n.id}`, botao: "Enviar" })),
    ...paraMontar.map((n) => ({
      chave: `m-${n.id}`,
      icone: "livro" as const,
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

  return (
    <>
      <Cabecalho
        titulo="Visão geral"
        acoes={
          total ? (
            <Link href="/rastro" className="btn btn-acao">
              <Icone nome="busca" /> Buscar negócios
            </Link>
          ) : undefined
        }
      />

      {!resumo.whatsapp?.ativo && (
        <Aviso tipo="alerta" className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          O WhatsApp está desligado: nada entra nem sai.
          <Link href="/conexoes?g=whatsapp" className="font-medium underline underline-offset-2">
            Ligar o WhatsApp
          </Link>
        </Aviso>
      )}

      {!total ? (
        <Vazio
          titulo="Nenhum negócio ainda"
          texto="Procure empresas por ramo e cidade. As que você escolher entram na esteira."
          acao={
            <Link href="/rastro" className="btn btn-acao">
              <Icone nome="busca" /> Buscar negócios
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          <Caixa titulo={qtd ? `Precisa de você (${qtd})` : "Precisa de você"} corpo="">
            {pendencias.length ? (
              <ul className="divide-y divide-linha">
                {pendencias.map((p) => (
                  <li key={p.chave} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <Icone nome={p.icone} className="h-[18px] w-[18px] shrink-0 text-tinta-3 max-sm:hidden" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{p.nome}</span>
                      <span className="block truncate text-[13px] text-tinta-3">{p.texto}</span>
                    </span>
                    {p.em && <span className="num shrink-0 text-[13px] text-tinta-3 max-sm:hidden">{quando(p.em)}</span>}
                    <Link href={p.href} className="btn btn-linha btn-sm min-w-[92px]" aria-label={`${p.botao}: ${p.nome}`}>
                      {p.botao}
                    </Link>
                  </li>
                ))}
                {restam.length > 0 && (
                  <li className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-3 text-[13px] sm:px-5">
                    {restam.map((r) => (
                      <Link key={r.texto} href={r.href} className="link toque">
                        Mais {r.n} {r.texto}
                      </Link>
                    ))}
                  </li>
                )}
              </ul>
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
            <Caixa titulo="Esteira" corpo="">
              <ul className="py-1.5">
                {etapas.map((e) => {
                  const v = conta[e.id] ?? 0;
                  return (
                    <li key={e.id}>
                      <Link href={`/esteira#${e.id}`} className="linha-clicavel flex h-9 items-center justify-between gap-3 px-4 text-[14px] focus-visible:outline-offset-[-2px] sm:px-5">
                        <span className={v ? "" : "text-tinta-3"}>{e.nome}</span>
                        <span className={`num ${v ? "font-medium" : "text-tinta-3"}`}>{v}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Caixa>

            <Caixa titulo="Últimos acontecimentos" corpo="">
              {ultimos.length ? (
                <ol className="divide-y divide-linha">
                  {ultimos.map((e) => (
                    <li key={e.id}>
                      <Link href={`/negocios/${e.negocio.id}`} className="linha-clicavel flex items-baseline gap-4 px-4 py-2.5 focus-visible:outline-offset-[-2px] sm:px-5">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-medium">{e.negocio.nome}</span>
                          <span className="block truncate text-[13px] text-tinta-3">
                            {autor(e)}: {e.midia === "audio" ? (e.transcricao ?? "mensagem de voz") : e.texto}
                          </span>
                        </span>
                        <span className="num shrink-0 text-[13px] text-tinta-3">{quando(e.criadoEm)}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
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
