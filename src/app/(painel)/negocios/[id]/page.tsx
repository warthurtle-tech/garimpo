import { MessagesSquareIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { anotar, apagarNegocio, criarPrevia, editarNegocio, mudarEtapa, novaCobranca } from "@/acoes/operacao";
import { botNaConversa } from "@/acoes/bot";
import { AcoesPrevia } from "@/components/acoes-previa";
import { Aviso, BotaoLink, Cabecalho, Caixa, Campo, dataHora, Linha, Linhas, quando, Vazio } from "@/components/blocos";
import { BriefingSite } from "@/components/briefing";
import { CampoCidade } from "@/components/campo-cidade";
import { Confirmar, Copiar, Enviar, Form, TextoLongo } from "@/components/cliente";
import { Gaveta, Recolhido } from "@/components/gaveta";
import { CamposPrevia } from "@/components/gerar-previa";
import { MenuAcoes } from "@/components/menu-acoes";
import { CamposEtapa } from "@/components/mudar-etapa";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { ativo, enderecoPublico } from "@/lib/config";
import { BRIEFING_VAZIO, CAMPOS_BRIEFING, lerFotos, sugestaoBriefing, usuarioInstagram, type StatusSite, type TextosBriefing } from "@/lib/briefing";
import { configPages } from "@/lib/cloudflare-pages";
import { db } from "@/lib/db";
import { AGENTES, brl, ETAPAS, NOME_ETAPA, NOME_MOTIVO, ordemEtapa, type Etapa, type Motivo } from "@/lib/etapas";
import { iaLigada } from "@/lib/ia/modelo";
import { marcacoes, VARIAVEIS } from "@/lib/modelos";
import { exigirUsuario } from "@/lib/sessao";
import { retomarFila } from "@/lib/sites/fila";
import { situacaoSites } from "@/lib/sites/montador";
import { cobrancaAberta, situacaoCobranca, situacaoPrevia } from "@/lib/situacao";
import { numeroLegivel } from "@/lib/telefone";
import { enderecoCurto } from "@/lib/texto";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await exigirUsuario();
  const n = await db.negocio.findUnique({ where: { id: (await params).id }, select: { nome: true } });
  return { title: n?.nome ?? "Negócio" };
}
// Montar um site com a IA passa de um minuto (só conta em hospedagem com limite de tempo).
export const maxDuration = 300;

/** Quantos acontecimentos aparecem antes de "Ver os mais antigos". */
const NO_HISTORICO = 12;
const CAMINHO = ETAPAS.filter((e) => e.id !== "DESCARTADO");
const DE_ONDE: Record<string, string> = {
  rastro: "Achado no Rastro",
  whatsapp: "Chegou pelo WhatsApp",
  api: "Cadastrado por outro programa",
  importacao: "Importado",
};

export default async function Negocio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ja?: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const { ja } = await searchParams;
  const n = await db.negocio.findUnique({
    where: { id },
    include: {
      eventos: { orderBy: { criadoEm: "desc" } },
      previas: { orderBy: { criadoEm: "desc" }, omit: { html: true }, include: { modelo: { select: { nome: true } } } },
      cobrancas: { orderBy: { criadoEm: "desc" } },
      bot: true,
      briefing: true,
    },
  });
  if (!n) notFound();
  const [modelos, base, checkout, pages, ia] = await Promise.all([db.modelo.findMany({ where: { ativo: true }, orderBy: { atualizadoEm: "desc" }, select: { id: true, nome: true, html: true } }), enderecoPublico(), ativo("checkout"), configPages(), iaLigada(), retomarFila()]);
  const sites = await situacaoSites(!!ia);
  const padrao = new Set<string>(VARIAVEIS.map((v) => v.id));
  const listaModelos = modelos.map((m) => ({ id: m.id, nome: m.nome, extras: marcacoes(m.html).filter((v) => !padrao.has(v)) }));

  const eMensagem = (e: { tipo: string }) => e.tipo === "MENSAGEM_ENVIADA" || e.tipo === "RESPOSTA_RECEBIDA";
  const mensagens = n.eventos.filter(eMensagem);
  // As mensagens têm a tela delas; aqui fica o que aconteceu com o negócio.
  const historico = n.eventos.filter((e) => !eMensagem(e) && e.tipo !== "RASCUNHO_IA");

  const agora = new Date();
  const vivas = n.previas.filter((p) => p.status !== "DESCARTADA");
  const descartadas = n.previas.filter((p) => p.status === "DESCARTADA");
  const paraAprovar = vivas.filter((p) => p.aConferir);
  const aberta = n.cobrancas.find((c) => cobrancaAberta(c, agora));

  // Lead sem briefing ainda: a tela mostra a sugestão; só vai para o banco quando salvar ou gerar.
  const b = n.briefing;
  const textosBriefing: TextosBriefing = b ? { ...BRIEFING_VAZIO, ...Object.fromEntries(CAMPOS_BRIEFING.map((c) => [c.id, b[c.id]])) } : sugestaoBriefing({ ...n, fichaBot: n.bot?.ficha });

  const temWhatsapp = !!(n.whatsapp || n.whatsappJid) && !n.semWhatsapp;
  const passo = proximoPasso({
    etapa: n.etapa,
    etapaEm: n.etapaEm,
    motivo: n.motivoDescarte,
    valorFechado: n.valorFechado,
    temWhatsapp,
    ultima: mensagens[0],
    paraAprovar: paraAprovar.length,
    previa: vivas.find((p) => !p.aConferir && p.expiraEm > agora),
    status: (b?.siteStatus ?? "") as StatusSite,
    aberta,
  });
  const conversa = `/conversas?n=${n.id}`;
  const etapaIdx = ordemEtapa(n.etapa);
  const perfil = usuarioInstagram(n.instagram);

  const cobrar = (variant: "default" | "outline") => (
    <Gaveta rotulo="Cobrar" variant={variant} titulo={`Cobrar ${n.nome}`} descricao={checkout ? undefined : "Antes, escolha em Conexões por onde você recebe."}>
      <Form acao={novaCobranca} fecharAoSalvar>
        <input type="hidden" name="negocioId" value={n.id} />
        <input type="hidden" name="nomeCliente" value={n.nome} />
        <Campo rotulo="O que está cobrando">
          <Input name="titulo" placeholder="Ex.: site e domínio por um ano" required />
        </Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Valor (R$)">
            <Input name="valor" inputMode="decimal" placeholder="497,00" required className="tabular-nums" />
          </Campo>
          <Campo rotulo="Vale por (dias)">
            <Input name="validade" type="number" min={1} max={90} defaultValue={7} className="tabular-nums" />
          </Campo>
        </div>
        <Campo rotulo="E-mail do cliente (opcional)">
          <Input name="email" type="email" />
        </Campo>
        <Enviar pendente="Gerando…">Gerar link de pagamento</Enviar>
      </Form>
    </Gaveta>
  );

  return (
    <>
      <Cabecalho
        voltar={{ href: `/esteira#${n.etapa}`, texto: "Esteira" }}
        titulo={n.nome}
        sub={[n.categoria, n.cidade, n.nota !== null ? `nota ${n.nota.toLocaleString("pt-BR")}${n.avaliacoes ? ` em ${n.avaliacoes.toLocaleString("pt-BR")} ${n.avaliacoes === 1 ? "avaliação" : "avaliações"}` : ""}` : null].filter(Boolean).join(" · ") || undefined}
        acoes={
          <>
            {passo.botao !== "conversa" && (
              <BotaoLink href={conversa} variant="outline">
                <MessagesSquareIcon data-icon="inline-start" />
                Conversar
              </BotaoLink>
            )}
            {passo.botao !== "cobrar" && cobrar("outline")}
            <MenuAcoes
              nome="Mais ações"
              itens={[
                { rotulo: "Editar dados", gaveta: { titulo: "Editar dados", conteudo: <FormEditar n={n} /> } },
                {
                  rotulo: "Fazer prévia com um modelo",
                  gaveta: {
                    titulo: "Prévia com um modelo",
                    descricao: "Nome, telefone e endereço do negócio entram sozinhos.",
                    conteudo: (
                      <Form acao={criarPrevia.bind(null, n.id)} fecharAoSalvar>
                        <CamposPrevia modelos={listaModelos} />
                      </Form>
                    ),
                  },
                },
              ]}
            />
          </>
        }
      />

      {ja && <Aviso className="mb-6">Este WhatsApp já era deste negócio. Nada novo foi cadastrado.</Aviso>}

      {/* Onde está e o que fazer agora */}
      <Caixa className="mb-6">
        <section aria-label="Etapa" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
            <p className="font-medium">{NOME_ETAPA[n.etapa as Etapa] ?? n.etapa}</p>
            <p className="text-foreground/80">{passo.texto}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {passo.botao === "conversa" && <BotaoLink href={conversa}>{passo.rotulo}</BotaoLink>}
            {passo.botao === "cobrar" && cobrar("default")}
            {passo.botao === "mover" && (
              <Form acao={mudarEtapa.bind(null, n.id)}>
                <input type="hidden" name="etapa" value={passo.para} />
                <Enviar>{passo.rotulo}</Enviar>
              </Form>
            )}
            <Gaveta rotulo="Mudar etapa" variant="outline" titulo="Mudar etapa" descricao="O negócio anda sozinho conforme a conversa. Use para corrigir.">
              <Form acao={mudarEtapa.bind(null, n.id)} fecharAoSalvar>
                <CamposEtapa etapa={n.etapa} motivo={n.motivoDescarte} valor={n.valorFechado ? (n.valorFechado / 100).toFixed(2).replace(".", ",") : ""} />
                <Enviar>Mudar etapa</Enviar>
              </Form>
            </Gaveta>
          </div>
        </section>
        <ol className="flex gap-1" aria-hidden>
          {CAMINHO.map((e, i) => (
            <li key={e.id} title={e.nome} className={cn("h-1 flex-1 rounded-full", n.etapa !== "DESCARTADO" && i <= etapaIdx ? "bg-primary" : "bg-accent")} />
          ))}
        </ol>
      </Caixa>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr]">
        <BriefingSite
          negocioId={n.id}
          textos={textosBriefing}
          fotos={lerFotos(b?.midia)}
          paleta={b?.paleta ?? ""}
          revisado={!!b?.revisadoEm}
          aberto={!n.previas.length && !!b}
          status={(b?.siteStatus ?? "") as StatusSite}
          erro={b?.siteErro ?? null}
          avisoFotos={b?.midiaAviso ?? null}
          sites={sites}
          quem={b?.siteQuem ?? null}
          pedida={b?.siteIa ?? ""}
          aprovar={paraAprovar.length > 0}
        >
          {n.previas.length > 0 && (
            <>
              {vivas.length > 0 && <Previas lista={vivas} nome={n.nome} base={base} pages={!!pages} agora={agora} />}
              {descartadas.length > 0 && (
                <Recolhido abrir={descartadas.length === 1 ? "Ver 1 prévia descartada" : `Ver ${descartadas.length} prévias descartadas`} fechar="Esconder as descartadas">
                  <Previas lista={descartadas} nome={n.nome} base={base} pages={!!pages} agora={agora} />
                </Recolhido>
              )}
            </>
          )}
        </BriefingSite>

        <div className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Caixa
            titulo="Contato"
            acoes={
              <Gaveta rotulo="Editar" variant="ghost" size="sm" className="-mr-2" titulo="Editar dados" nome="Editar dados">
                <FormEditar n={n} />
              </Gaveta>
            }
          >
            <dl className="flex flex-col gap-2.5">
              <Dado rotulo="WhatsApp">
                <span className="tabular-nums">{n.whatsapp ? numeroLegivel(n.whatsapp) : "Não tem"}</span>
                {n.semWhatsapp && <span className="block text-destructive">Este número não tem WhatsApp.</span>}
              </Dado>
              {n.telefone && numeroLegivel(n.telefone) !== numeroLegivel(n.whatsapp) && (
                <Dado rotulo="Telefone">
                  <span className="tabular-nums">{numeroLegivel(n.telefone)}</span>
                </Dado>
              )}
              {n.endereco && <Dado rotulo="Endereço">{n.linkMaps ? <Fora href={n.linkMaps}>{n.endereco}</Fora> : n.endereco}</Dado>}
              <Dado rotulo="Site">{n.site ? <Fora href={n.site}>{enderecoCurto(n.site)}</Fora> : "Não tem"}</Dado>
              {n.instagram && <Dado rotulo="Instagram">{perfil ? <Fora href={`https://www.instagram.com/${perfil}/`}>@{perfil}</Fora> : n.instagram}</Dado>}
              {n.valorFechado ? (
                <Dado rotulo="Fechou por">
                  <span className="tabular-nums">{brl(n.valorFechado)}</span>
                </Dado>
              ) : null}
            </dl>
            {n.observacoes && (
              <>
                <Separator />
                <TextoLongo texto={n.observacoes} className="text-foreground/80" />
              </>
            )}
          </Caixa>

          <Caixa
            rente
            titulo="Conversa"
            acoes={
              mensagens.length > 0 && (
                <Link href={conversa} className="link">
                  Ver {mensagens.length === 1 ? "a mensagem" : `as ${mensagens.length} mensagens`}
                </Link>
              )
            }
          >
            {mensagens.length ? (
              <Linhas>
                {mensagens
                  .slice(0, 2)
                  .reverse()
                  .map((m) => (
                    <div key={m.id} role="listitem" className="flex flex-col gap-0.5 px-4 py-3 sm:px-5">
                      <p className="flex justify-between gap-3 text-muted-foreground">
                        <span className="truncate">{m.tipo === "RESPOSTA_RECEBIDA" ? "Cliente" : `${m.agenteNome ?? AGENTES[m.agente] ?? m.agente}${m.porIa ? " (IA)" : ""}`}</span>
                        <span className="shrink-0 tabular-nums">{quando(m.criadoEm)}</span>
                      </p>
                      <p className="line-clamp-3 wrap-anywhere">{m.midia === "audio" ? (m.transcricao ?? "Mensagem de voz") : m.texto}</p>
                    </div>
                  ))}
              </Linhas>
            ) : (
              <p className="px-4 py-4 text-muted-foreground sm:px-5">Nenhuma mensagem ainda.</p>
            )}
            {n.bot && <Bot id={n.id} bot={n.bot} parada={n.conversaPausada} agora={agora} />}
          </Caixa>

          {n.cobrancas.length > 0 && (
            <Caixa titulo="Cobranças" rente>
              <Linhas>
                {n.cobrancas.map((c) => (
                  <Linha key={c.id} titulo={c.titulo} texto={`${brl(c.valor)} · ${situacaoCobranca(c, agora).texto.toLowerCase()}${c.status === "PAGA" && c.pagaEm ? ` ${quando(c.pagaEm)}` : ""}`}>
                    {cobrancaAberta(c, agora) && <Copiar texto={`${base}/pagar/${c.token}`} rotulo="Copiar link" />}
                  </Linha>
                ))}
              </Linhas>
            </Caixa>
          )}
        </div>

        <Caixa titulo="Histórico" rente>
          <div className="border-b px-4 py-3.5 sm:px-5">
            <Form acao={anotar.bind(null, n.id)} limparAoSalvar>
              <InputGroup>
                <InputGroupInput name="texto" placeholder="Nova nota" aria-label="Nota" autoComplete="off" />
                <InputGroupAddon align="inline-end">
                  <Enviar variant="ghost" size="sm" className="h-7 pointer-coarse:h-9">
                    Anotar
                  </Enviar>
                </InputGroupAddon>
              </InputGroup>
            </Form>
          </div>
          {historico.length ? (
            <>
              <Eventos lista={historico.slice(0, NO_HISTORICO)} />
              {historico.length > NO_HISTORICO && (
                <Recolhido rente abrir={`Ver os ${historico.length - NO_HISTORICO} mais antigos`}>
                  <Eventos lista={historico.slice(NO_HISTORICO)} />
                </Recolhido>
              )}
            </>
          ) : (
            <Vazio dentro titulo="Nada por aqui ainda" texto="Mudanças de etapa, prévias, cobranças e notas aparecem aqui." />
          )}
        </Caixa>
      </div>

      <footer className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-muted-foreground">
          {DE_ONDE[n.origem] ?? "Cadastrado à mão"} em {dataHora(n.criadoEm).replace(",", " às")}
        </p>
        <Confirmar acao={apagarNegocio.bind(null, n.id)} titulo={`Apagar ${n.nome}?`} aviso="Vão junto a conversa, as prévias e o histórico. Não dá para desfazer." sim="Apagar negócio" variant="ghost" className="-mx-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive">
          Apagar negócio
        </Confirmar>
      </footer>
    </>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-3">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}

function Fora({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="underline decoration-input underline-offset-[3px] hover:decoration-foreground">
      {children}
    </a>
  );
}

type EventoNaTela = { id: string; texto: string; agente: string; agenteNome: string | null; criadoEm: Date };
function Eventos({ lista }: { lista: EventoNaTela[] }) {
  return (
    <ol>
      {lista.map((e) => (
        <li key={e.id} className="flex items-baseline justify-between gap-4 border-b px-4 py-3 last:border-b-0 sm:px-5">
          <div className="min-w-0">
            <p className="wrap-anywhere">{e.texto}</p>
            <p className="text-muted-foreground">{e.agenteNome ?? AGENTES[e.agente] ?? e.agente}</p>
          </div>
          <time dateTime={e.criadoEm.toISOString()} className="shrink-0 text-muted-foreground tabular-nums">
            {dataHora(e.criadoEm)}
          </time>
        </li>
      ))}
    </ol>
  );
}

type PreviaDaFicha = { id: string; slug: string; ia: string | null; modelo: { nome: string }; status: string; aConferir: boolean; expiraEm: Date; criadoEm: Date; visitas: number; vistaEm: Date | null; linkPublico: string | null };
function Previas({ lista, nome, base, pages, agora }: { lista: PreviaDaFicha[]; nome: string; base: string; pages: boolean; agora: Date }) {
  return (
    <ul className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
      {lista.map((p) => {
        const s = situacaoPrevia(p, agora);
        return (
          <li key={p.id} className="flex min-w-0 flex-col gap-2.5">
            <a href={`/p/${p.slug}`} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden className="miniatura block rounded-lg border">
              <iframe src={`/p/${p.slug}`} title={`Prévia de ${nome}`} sandbox="" loading="lazy" tabIndex={-1} />
            </a>
            <div>
              <p className="flex items-center justify-between gap-2">
                <span className="truncate font-medium" title={p.ia ?? p.modelo.nome}>
                  {p.ia ?? p.modelo.nome}
                </span>
                <Badge variant={s.tom}>{s.texto}</Badge>
              </p>
              <p className="text-muted-foreground">{p.visitas ? `${p.visitas === 1 ? "1 visita" : `${p.visitas} visitas`}${p.vistaEm ? `, última ${quando(p.vistaEm)}` : ""}` : `Feita ${quando(p.criadoEm)}, sem visitas`}</p>
            </div>
            <AcoesPrevia p={{ id: p.id, slug: p.slug, link: p.linkPublico || `${base}/p/${p.slug}`, nome, status: p.status, aprovar: p.aConferir, vencida: p.expiraEm < agora, publicada: !!p.linkPublico }} pages={pages} />
          </li>
        );
      })}
    </ul>
  );
}

type EstadoBot = { pausadaAte: Date | null; pausaMotivo: string | null; status: string; roteiro: string | null; followups: number; aviso: string | null };
function Bot({ id, bot, parada, agora }: { id: string; bot: EstadoBot; parada: boolean; agora: Date }) {
  const calado = !!bot.pausadaAte && bot.pausadaAte > agora;
  const estado = parada
    ? "Conversa parada: ninguém escreve"
    : calado
      ? `Bot parado até ${dataHora(bot.pausadaAte)}`
      : bot.status === "encerrado"
        ? "Bot encerrou, volta se o cliente chamar"
        : "Bot respondendo";
  const apoio = [calado ? bot.pausaMotivo : null, bot.roteiro ? `Roteiro: ${bot.roteiro}` : null, bot.followups ? `${bot.followups === 1 ? "1 retomada" : `${bot.followups} retomadas`}` : null].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-1 basis-40">
        <p>{estado}</p>
        {apoio && <p className="text-muted-foreground">{apoio}</p>}
        {bot.aviso && <p className="text-warning wrap-anywhere">{bot.aviso}</p>}
      </div>
      <form action={botNaConversa.bind(null, id, calado || parada)}>
        <Enviar variant="outline" size="sm">
          {calado || parada ? "Ligar o bot" : "Parar o bot"}
        </Enviar>
      </form>
    </div>
  );
}

type DadosNegocio = { id: string; nome: string; whatsapp: string | null; cidade: string | null; categoria: string | null; instagram: string | null; endereco: string | null; site: string | null; observacoes: string | null };
function FormEditar({ n }: { n: DadosNegocio }) {
  return (
    <Form acao={editarNegocio.bind(null, n.id)} fecharAoSalvar>
      <Campo rotulo="Nome">
        <Input name="nome" defaultValue={n.nome} required />
      </Campo>
      <div className="grid gap-5 sm:grid-cols-2">
        <Campo rotulo="WhatsApp">
          <Input name="whatsapp" type="tel" defaultValue={n.whatsapp ? numeroLegivel(n.whatsapp) : ""} placeholder="(54) 99999-0000" className="tabular-nums" />
        </Campo>
        <Campo rotulo="Instagram">
          <Input name="instagram" defaultValue={n.instagram ?? ""} placeholder="@perfil" autoCapitalize="none" />
        </Campo>
        <Campo rotulo="Cidade">
          <CampoCidade valor={n.cidade ?? ""} />
        </Campo>
        <Campo rotulo="Ramo">
          <Input name="categoria" defaultValue={n.categoria ?? ""} />
        </Campo>
      </div>
      <Campo rotulo="Endereço">
        <Input name="endereco" defaultValue={n.endereco ?? ""} />
      </Campo>
      <Campo rotulo="Site">
        <Input name="site" defaultValue={n.site ?? ""} inputMode="url" autoCapitalize="none" />
      </Campo>
      <Campo rotulo="Observações">
        <Textarea name="observacoes" defaultValue={n.observacoes ?? ""} className="min-h-20" />
      </Campo>
      <Enviar>Salvar</Enviar>
    </Form>
  );
}

type Passo = { texto: string; botao?: "conversa" | "cobrar" | "mover"; rotulo?: string; para?: Etapa };

/** O que está acontecendo com este negócio e a próxima coisa a fazer, conforme a etapa. */
function proximoPasso(x: {
  etapa: string;
  etapaEm: Date | null;
  motivo: string | null;
  valorFechado: number | null;
  temWhatsapp: boolean;
  ultima?: { tipo: string; criadoEm: Date };
  paraAprovar: number;
  previa?: { visitas: number; vistaEm: Date | null };
  status: StatusSite;
  aberta?: { valor: number; expiraEm: Date };
}): Passo {
  if (x.etapa === "DESCARTADO") return { texto: x.motivo ? `Saiu da esteira: ${(NOME_MOTIVO[x.motivo as Motivo] ?? x.motivo).toLowerCase()}.` : "Saiu da esteira." };
  if (x.paraAprovar) return { texto: x.paraAprovar === 1 ? "O site ficou pronto. Confira e aprove para poder enviar." : `${x.paraAprovar} versões do site ficaram prontas. Confira e aprove uma para poder enviar.` };
  if (x.status === "na_fila" || x.status === "gerando") return { texto: x.status === "na_fila" ? "O site está na fila para ser montado." : "O site está sendo montado." };
  const doCliente = x.ultima?.tipo === "RESPOSTA_RECEBIDA";
  const falar = (texto: string): Passo => (doCliente ? { texto: `${texto} O cliente escreveu ${quando(x.ultima!.criadoEm)}.`.trim(), botao: "conversa", rotulo: "Responder" } : { texto, botao: "conversa", rotulo: "Abrir conversa" });
  switch (x.etapa) {
    case "ENCONTRADO":
      return { texto: x.status === "erro" ? "A IA não conseguiu montar o site. Veja o motivo abaixo e tente de novo." : "Falta o site: confira o briefing e gere, para ter o que mostrar na primeira mensagem." };
    case "BRIEFING":
      if (!x.previa) return { texto: x.status === "erro" ? "A IA não conseguiu montar o site. Veja o motivo abaixo e tente de novo." : "O cliente já contou o que quer. Falta montar o site." };
      return x.temWhatsapp ? { texto: "O site está aprovado. Falta enviar.", botao: "conversa", rotulo: "Enviar a prévia" } : { texto: "O site está aprovado, mas o negócio não tem WhatsApp." };
    case "PREVIA_PRONTA":
      return x.temWhatsapp ? { texto: "A prévia está pronta. Falta enviar.", botao: "conversa", rotulo: "Enviar a prévia" } : { texto: "A prévia está pronta, mas o negócio não tem WhatsApp." };
    case "CONTATADO":
      return falar(doCliente ? "" : `Mensagem enviada${x.ultima ? ` ${quando(x.ultima.criadoEm)}` : ""}. Esperando a resposta.`);
    case "RESPONDEU":
      return falar(doCliente ? "" : "Conversa em andamento, a última mensagem foi daqui.");
    case "PREVIA_ENVIADA":
      return falar(x.previa?.visitas ? `O cliente abriu a prévia ${x.previa.visitas === 1 ? "1 vez" : `${x.previa.visitas} vezes`}${x.previa.vistaEm ? `, a última ${quando(x.previa.vistaEm)}` : ""}.` : "O cliente ainda não abriu a prévia.");
    case "NEGOCIANDO":
      return x.aberta ? falar(`Cobrança de ${brl(x.aberta.valor)} aberta, vale até ${x.aberta.expiraEm.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}.`) : { texto: "Nenhuma cobrança aberta.", botao: "cobrar" };
    case "FECHADO":
      return { texto: `Pagou${x.valorFechado ? ` ${brl(x.valorFechado)}` : ""}. Falta começar o trabalho.`, botao: "mover", rotulo: "Começar a produção", para: "PRODUCAO" };
    case "PRODUCAO":
      return { texto: "Trabalho em andamento.", botao: "mover", rotulo: "Marcar como entregue", para: "ENTREGUE" };
    default:
      return { texto: `Trabalho entregue${x.etapaEm ? ` ${quando(x.etapaEm)}` : ""}.` };
  }
}
