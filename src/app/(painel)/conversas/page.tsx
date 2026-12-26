import { ArrowLeftIcon, MicIcon, PauseIcon, PlayIcon, SquareArrowOutUpRightIcon, UserPlusIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { apagarAvulsa, enviarNaAvulsa, salvarIa, virarNegocio } from "@/acoes/conversas";
import { conectarWhatsapp, desconectarWhatsapp, enviarDoPainel, pausarConversa } from "@/acoes/operacao";
import { Abas } from "@/components/abas";
import { BotaoLink, Campo, Iniciais, SeloEtapa, Vazio } from "@/components/blocos";
import { BuscaViva } from "@/components/busca-viva";
import { AoMudar, Atualizar, Confirmar, Enviar, Form } from "@/components/cliente";
import { AreaMensagens, BaixarConta, Escrever, Saindo } from "@/components/conversa";
import { Alternativas, Escolha } from "@/components/escolhas";
import { Gaveta } from "@/components/gaveta";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Textarea } from "@/components/ui/textarea";
import { hora, Mensagens, mesmoDia, Selo, type Item as ItemConversa, type MsgTela } from "@/components/whatsapp";
import { Rascunho } from "@/components/whatsapp-cliente";
import { configBot } from "@/lib/bot/config";
import { configConversa, enderecoPublico } from "@/lib/config";
import { situacaoEnvio, type Bloqueio } from "@/lib/conversa";
import { db } from "@/lib/db";
import { AGENTES, NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { lerAgente } from "@/lib/ia/config";
import { iaLigada } from "@/lib/ia/modelo";
import { marcaConversas } from "@/lib/marca-conversas";
import { urlMidia } from "@/lib/midia";
import { conversasEsperando } from "@/lib/pendencias";
import { inicioDoDia } from "@/lib/regras";
import { exigirUsuario } from "@/lib/sessao";
import { numeroLegivel } from "@/lib/telefone";
import { semAcento } from "@/lib/texto";
import { cn } from "@/lib/utils";
import { vozLigada } from "@/lib/voz";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const metadata = { title: "Conversas" };

const NOME_ESTADO: Record<string, string> = {
  sem_configuracao: "Ligar o WhatsApp",
  fora_do_ar: "WhatsApp fora do ar",
  desconectado: "WhatsApp desconectado",
  aguardando_qr: "Ler o QR code",
  reconectando: "Reconectando",
  conectado: "WhatsApp",
};

/** Para caber ao lado do título na coluna do computador e nos celulares mais estreitos. */
const NOME_CURTO: Record<string, string> = { fora_do_ar: "Fora do ar", desconectado: "Desconectado" };

const NOME_IA: Record<string, string> = { anthropic: "Claude", openai: "ChatGPT", google: "Gemini", xai: "Grok", deepseek: "DeepSeek", openrouter: "OpenRouter", compativel: "IA própria" };

const TIPOS = ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"];

/** Na 1ª vez desta versão, tudo que já existia conta como lido (para não acender 500 bolinhas). */
async function marcarAntigasComoLidas() {
  if (await db.config.findUnique({ where: { chave: "versao.lidas" } })) return;
  await db.evento.updateMany({ where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, data: { lidaEm: new Date() } });
  await db.config.create({ data: { chave: "versao.lidas", valor: "1" } });
}

type ItemLista = { id: string; href: string; nome: string; telefone: string | null; em: Date; previa: string; quem: string | null; audio: boolean; naoLidas: number; pausada?: boolean; rascunho?: string };

export default async function Conversas({ searchParams }: { searchParams: Promise<{ n?: string; a?: string; f?: string; ver?: string; q?: string }> }) {
  const { n: selecionado, a: avulsaId, f = "todas", ver, q: busca = "" } = await searchParams;
  const fora = ver === "todas";
  const procurando = semAcento(busca.trim());
  const usuario = await exigirUsuario();
  // Antes de ler as mensagens: se chegar uma no meio do caminho, a tela percebe e se refaz.
  const marca = await marcaConversas();
  await marcarAntigasComoLidas();

  // Abrir a conversa marca as respostas como lidas.
  const marcou = selecionado ? (await db.evento.updateMany({ where: { negocioId: selecionado, tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, data: { lidaEm: new Date() } })).count : 0;
  if (avulsaId) await db.conversaAvulsa.updateMany({ where: { id: avulsaId }, data: { naoLidas: 0 } });

  const esperando = await conversasEsperando();
  const idsEsperando = new Set(esperando.map((e) => e.negocioId));
  const [s, cfg, ultimas, naoLidas, rascunhos, iaHoje, agente, ia, voz, avulsas, foraNovas, bot] = await Promise.all([
    situacaoWhatsapp(),
    configConversa(),
    fora
      ? []
      : db.evento.findMany({
          where: {
            tipo: { in: TIPOS },
            ...(f === "novas" ? { negocioId: { in: [...idsEsperando, ...(selecionado ? [selecionado] : [])] } } : {}),
            ...(f === "paradas" ? { negocio: { conversaPausada: true } } : {}),
          },
          orderBy: { criadoEm: "desc" },
          distinct: ["negocioId"],
          take: procurando ? 2000 : 120,
          include: { negocio: { select: { id: true, nome: true, whatsapp: true, conversaPausada: true } } },
        }),
    db.evento.groupBy({ by: ["negocioId"], where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null, automatica: false }, _count: { _all: true } }),
    db.evento.findMany({ where: { tipo: "RASCUNHO_IA" }, select: { negocioId: true, texto: true } }),
    db.evento.count({ where: { porIa: true, criadoEm: { gte: inicioDoDia() } } }),
    lerAgente(),
    iaLigada(),
    vozLigada(),
    fora ? db.conversaAvulsa.findMany({ orderBy: { ultimaEm: "desc" }, take: procurando ? 2000 : 150, include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 1 } } }) : [],
    db.conversaAvulsa.count({ where: { naoLidas: { gt: 0 } } }),
    configBot(),
  ]);
  const lidasPorNegocio = new Map(naoLidas.map((x) => [x.negocioId, x._count._all]));
  const rascunhoDe = new Map(rascunhos.map((x) => [x.negocioId, x.texto]));

  const q = (extra: Record<string, string> = {}) => {
    const p = new URLSearchParams({ ...(fora ? { ver: "todas" } : f === "todas" ? {} : { f }), ...(busca ? { q: busca } : {}), ...extra });
    return p.size ? `/conversas?${p}` : "/conversas";
  };

  let lista: ItemLista[] = fora
    ? avulsas.map((c) => {
        const m = c.mensagens[0];
        return {
          id: c.id,
          href: q({ a: c.id }),
          nome: c.nome || numeroLegivel(c.telefone) || c.jid.split("@")[0],
          telefone: c.telefone,
          em: c.ultimaEm,
          previa: m ? (m.midia === "audio" ? m.transcricao || "Mensagem de voz" : m.texto) : "",
          quem: m?.deMim ? "Você" : null,
          audio: m?.midia === "audio",
          naoLidas: c.naoLidas,
        };
      })
    : ultimas.map((e) => ({
        id: e.negocio.id,
        href: q({ n: e.negocio.id }),
        nome: e.negocio.nome,
        telefone: e.negocio.whatsapp,
        em: e.criadoEm,
        previa: e.midia === "audio" ? e.transcricao || "Mensagem de voz" : e.texto,
        quem: e.tipo === "MENSAGEM_ENVIADA" ? (e.porIa ? "Bot" : "Você") : e.automatica ? "Resposta automática" : null,
        audio: e.midia === "audio",
        naoLidas: lidasPorNegocio.get(e.negocio.id) ?? 0,
        pausada: e.negocio.conversaPausada,
        rascunho: rascunhoDe.get(e.negocio.id),
      }));
  if (f === "ia" && !fora) {
    const comIa = new Set((await db.evento.findMany({ where: { porIa: true, negocioId: { in: lista.map((x) => x.id) } }, select: { negocioId: true }, distinct: ["negocioId"] })).map((x) => x.negocioId));
    lista = lista.filter((x) => comIa.has(x.id) || x.rascunho);
  }
  if (procurando) {
    const numeros = busca.replace(/\D/g, "");
    lista = lista.filter((x) => semAcento(x.nome).includes(procurando) || (numeros.length > 2 && !!x.telefone?.includes(numeros))).slice(0, 120);
  }

  // Conversa aberta
  const conversa = selecionado
    ? await db.negocio.findUnique({
        where: { id: selecionado },
        include: { eventos: { where: { tipo: { in: [...TIPOS, "NOTA", "RASCUNHO_IA"] } }, orderBy: { criadoEm: "asc" } }, previas: { where: { status: { not: "DESCARTADA" }, aConferir: false, expiraEm: { gt: new Date() } }, orderBy: { criadoEm: "desc" }, take: 1 } },
      })
    : null;
  const avulsa = !conversa && avulsaId ? await db.conversaAvulsa.findUnique({ where: { id: avulsaId }, include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 500 } } }) : null;
  const [envio, base] = conversa ? await Promise.all([situacaoEnvio(conversa.id, true), enderecoPublico()]) : [null, ""];
  const conectado = s.estado === "conectado";
  const aberta = !!(conversa || avulsa);

  const itensNegocio: ItemConversa[] = conversa
    ? conversa.eventos
        .filter((e) => e.tipo !== "RASCUNHO_IA")
        .map((e) =>
          e.tipo === "NOTA"
            ? { id: e.id, nota: e.texto, em: e.criadoEm }
            : ({
                id: e.id,
                nossa: e.tipo === "MENSAGEM_ENVIADA",
                texto: e.texto,
                em: e.criadoEm,
                midia: e.midia,
                midiaUrl: urlMidia(e.midiaArquivo),
                transcricao: e.transcricao,
                automatica: e.automatica,
                porIa: e.porIa,
                autor: e.tipo === "MENSAGEM_ENVIADA" ? (e.agenteNome ?? AGENTES[e.agente] ?? null) : null,
                podeTranscrever: true,
              } satisfies MsgTela),
        )
    : [];
  const rascunho = conversa?.eventos.find((e) => e.tipo === "RASCUNHO_IA");
  const itensAvulsa: MsgTela[] = avulsa
    ? avulsa.mensagens.map((m) => ({ id: m.id, nossa: m.deMim, texto: m.texto, em: m.criadoEm, midia: m.midia, midiaUrl: urlMidia(m.midiaArquivo), transcricao: m.transcricao, automatica: m.automatica })).reverse()
    : [];
  const ultimos = (itens: ItemConversa[]) => itens.slice(-30).map((x) => x.id);
  const nomeAvulsa = avulsa ? avulsa.nome || numeroLegivel(avulsa.telefone) || avulsa.jid.split("@")[0] : "";
  const previa = conversa?.previas[0];

  const filtros = [
    { id: "todas", href: "/conversas", rotulo: "Todas" },
    { id: "novas", href: "/conversas?f=novas", rotulo: "Esperando", conta: esperando.length || undefined },
    { id: "paradas", href: "/conversas?f=paradas", rotulo: "Paradas" },
    { id: "fora", href: "/conversas?ver=todas", rotulo: "Fora da esteira", conta: foraNovas || undefined },
  ];
  const aviso = cfg.somenteTeste
    ? `Modo teste: só envia para ${cfg.numerosTeste.length ? `${cfg.numerosTeste.length} ${cfg.numerosTeste.length === 1 ? "número" : "números"} de teste` : "números de teste, e nenhum está cadastrado"}.`
    : cfg.pausado
      ? bot.ligado
        ? "Primeiras mensagens pausadas. O bot segue respondendo."
        : "Envio automático pausado."
      : null;

  return (
    <div data-cheia className="grid h-full lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[384px_minmax(0,1fr)]">
      {s.estado !== "sem_configuracao" && <Atualizar segundos={s.estado === "aguardando_qr" || s.estado === "reconectando" ? 4 : 20} />}
      {conectado && <AoMudar url="/api/conversas/marca" marca={marca} />}
      {marcou > 0 && <BaixarConta key={selecionado} />}

      <section aria-label="Lista de conversas" className={cn("min-h-0 flex-col bg-card lg:flex lg:border-r", aberta ? "hidden" : "flex")}>
        <div className="flex shrink-0 flex-col gap-3 border-b px-4 pt-4 pb-3">
          <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
            <h1 className="flex-1 text-2xl leading-9">Conversas</h1>
            <AjustesWhatsapp s={s} conectado={conectado} />
            <AjustesIa ia={ia} hoje={iaHoje} modo={agente.modo} instrucoes={agente.instrucoes} vozIa={agente.voz} temVoz={!!voz} botLigado={bot.ligado} />
          </div>
          <BuscaViva rotulo="Buscar nome ou número" />
          <Abas nome="Filtro" atual={fora ? "fora" : f} itens={filtros} className="[&_a]:px-1.5" />
        </div>
        {aviso && (
          <Alert role="status" className="shrink-0 rounded-none border-x-0 border-t-0 py-2.5">
            <AlertDescription>
              {aviso} <Link href="/travas">Mudar</Link>
            </AlertDescription>
          </Alert>
        )}
        <div className="rolagem min-h-0 flex-1 pb-[env(safe-area-inset-bottom,0px)]">
          {lista.length ? (
            <ItemGroup className="gap-0">
              {lista.map((x) => (
                <LinhaConversa key={x.id} x={x} aqui={x.id === (selecionado ?? avulsaId)} />
              ))}
            </ItemGroup>
          ) : (
            <ListaVazia busca={busca} fora={fora} f={f} semWhatsapp={s.estado === "sem_configuracao"} />
          )}
        </div>
      </section>

      <section
        aria-label={conversa ? `Conversa com ${conversa.nome}` : avulsa ? `Conversa com ${nomeAvulsa}` : "Conversa"}
        data-conversa-aberta={aberta || undefined}
        className={cn("min-h-0 min-w-0 flex-col", aberta ? "flex" : "hidden lg:flex")}
      >
        {conversa ? (
          <Fragment key={conversa.id}>
            <TopoConversa
              voltar={q()}
              nome={conversa.nome}
              titulo={
                <Link href={`/negocios/${conversa.id}`} className="hover:underline">
                  {conversa.nome}
                </Link>
              }
              sub={
                <>
                  <span className="truncate tabular-nums max-[359px]:hidden">{numeroLegivel(conversa.whatsapp) || "Sem número"}</span>
                  <SeloEtapa etapa={conversa.etapa} nome={NOME_ETAPA[conversa.etapa as Etapa] ?? conversa.etapa} />
                </>
              }
            >
              {!conversa.conversaPausada && (
                <form action={pausarConversa.bind(null, conversa.id, true)}>
                  <Enviar variant="ghost" size="sm" className={SO_ICONE} title="Ninguém escreve para este negócio, nem o bot, até você retomar">
                    <PauseIcon data-icon="inline-start" />
                    <span className="@max-xl/topo:sr-only">Parar conversa</span>
                  </Enviar>
                </form>
              )}
              <BotaoLink href={`/negocios/${conversa.id}`} variant="outline" size="sm" className={SO_ICONE} title="Abrir a ficha do negócio">
                <SquareArrowOutUpRightIcon data-icon="inline-start" />
                <span className="@max-xl/topo:sr-only">Abrir ficha</span>
              </BotaoLink>
            </TopoConversa>
            <AreaMensagens ultima={rascunho?.id ?? itensNegocio.at(-1)?.id ?? ""}>
              {itensNegocio.length === 0 && <Selo>Nenhuma mensagem ainda. Mande a primeira.</Selo>}
              <Mensagens itens={itensNegocio} />
              {rascunho && <Rascunho key={rascunho.id} id={rascunho.id} texto={rascunho.texto} motivo={rascunho.transcricao} temVoz={!!voz} />}
              <Saindo conversa={conversa.id} autor={usuario.nome} antes={itensNegocio.at(-1)} registros={ultimos(itensNegocio)} />
            </AreaMensagens>
            {envio && !envio.pode && BARRADO[envio.motivo!] ? (
              <EnvioParado id={conversa.id} motivo={envio.motivo!} />
            ) : (
              <Escrever
                acao={enviarDoPainel.bind(null, conversa.id)}
                negocioId={conversa.id}
                temIa={!!ia}
                temVoz={!!voz}
                previa={previa ? previa.linkPublico || `${base}/p/${previa.slug}` : null}
              />
            )}
          </Fragment>
        ) : avulsa ? (
          <Fragment key={avulsa.id}>
            <TopoConversa voltar={q()} nome={nomeAvulsa} titulo={nomeAvulsa} sub={<span className="truncate tabular-nums">{numeroLegivel(avulsa.telefone) || avulsa.jid}</span>}>
              <Confirmar acao={apagarAvulsa.bind(null, avulsa.id)} titulo={`Tirar ${nomeAvulsa} da lista?`} aviso="A conversa some daqui. No WhatsApp ela continua." sim="Tirar da lista" variant="ghost">
                Tirar
              </Confirmar>
              <Gaveta
                size="sm"
                className={SO_ICONE}
                rotulo={
                  <>
                    <UserPlusIcon data-icon="inline-start" />
                    <span className="@max-xl/topo:sr-only">Pôr na esteira</span>
                  </>
                }
                titulo="Pôr na esteira"
                descricao="Vira um negócio, com toda a conversa junto, e o bot pode responder."
              >
                <Form acao={virarNegocio.bind(null, avulsa.id)}>
                  <Campo rotulo="Nome do negócio">
                    <Input name="nome" defaultValue={avulsa.nome ?? ""} placeholder="Como o negócio se chama" />
                  </Campo>
                  <Enviar>Criar negócio</Enviar>
                </Form>
              </Gaveta>
            </TopoConversa>
            <AreaMensagens ultima={itensAvulsa.at(-1)?.id ?? ""}>
              <Selo>Este número não está na esteira. Só você responde por aqui, o bot não entra.</Selo>
              <Mensagens itens={itensAvulsa} />
              <Saindo conversa={avulsa.id} autor={null} antes={itensAvulsa.at(-1)} registros={ultimos(itensAvulsa)} />
            </AreaMensagens>
            <Escrever acao={enviarNaAvulsa.bind(null, avulsa.id)} conversaId={avulsa.id} temVoz={!!voz} />
          </Fragment>
        ) : (
          <Vazio dentro titulo="Escolha uma conversa" texto={esperando.length ? `${esperando.length === 1 ? "Uma está" : `${esperando.length} estão`} esperando resposta.` : "Ninguém está esperando resposta."} />
        )}
      </section>
    </div>
  );
}

/** Botão do topo que, no celular, fica só com o ícone. */
const SO_ICONE = "@max-xl/topo:size-8 @max-xl/topo:px-0 @max-xl/topo:has-data-[icon=inline-start]:pl-0 pointer-coarse:@max-xl/topo:size-9.5";

/** Uma conversa na lista: quem é, quando foi a última e o começo dela. */
function LinhaConversa({ x, aqui }: { x: ItemLista; aqui: boolean }) {
  const novo = x.naoLidas > 0;
  return (
    <div role="listitem">
      <Item variant="row" render={<Link href={x.href} aria-current={aqui ? "true" : undefined} />} className={cn("gap-3 py-2.5 sm:px-4", aqui && "bg-accent [a]:hover:bg-accent **:data-[slot=avatar-fallback]:bg-background")}>
        <Iniciais nome={x.nome} />
        <ItemContent>
          <div className="flex items-baseline gap-2">
            <ItemTitle className={cn("block min-w-0 flex-1 truncate", novo && "font-semibold")}>{x.nome}</ItemTitle>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{mesmoDia(x.em, new Date()) ? hora(x.em) : x.em.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
          </div>
          <div className="flex items-center gap-2">
            <ItemDescription className={cn("min-w-0 flex-1 truncate", novo && "text-foreground")}>
              {x.rascunho ? (
                <>
                  <span className="text-info">Rascunho:</span> {x.rascunho}
                </>
              ) : (
                <>
                  {x.quem && `${x.quem}: `}
                  {x.audio && <MicIcon className="mr-0.5 inline size-3.5 align-[-2px]" aria-label="Áudio:" />}
                  {x.previa}
                </>
              )}
            </ItemDescription>
            {x.pausada && <Badge variant="secondary">Parada</Badge>}
            {novo && (
              <Badge className="min-w-5 px-1.5 tabular-nums">
                {x.naoLidas}
                <span className="sr-only"> não lidas</span>
              </Badge>
            )}
          </div>
        </ItemContent>
      </Item>
    </div>
  );
}

function TopoConversa({ voltar, nome, titulo, sub, children }: { voltar: string; nome: string; titulo: ReactNode; sub: ReactNode; children: ReactNode }) {
  return (
    <header className="@container/topo flex shrink-0 items-center gap-2 border-b bg-card px-3 pt-[calc(--spacing(2.5)+env(safe-area-inset-top,0px))] pb-2.5 sm:px-4">
      <BotaoLink href={voltar} variant="ghost" size="icon" className="-mr-1 -ml-2 lg:hidden" aria-label="Voltar para a lista">
        <ArrowLeftIcon />
      </BotaoLink>
      <Iniciais nome={nome} className="mr-1 max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <h2 className="truncate leading-5 font-medium">{titulo}</h2>
        <div className="flex items-center gap-1.5 text-muted-foreground">{sub}</div>
      </div>
      {children}
    </header>
  );
}

/** Bloqueios em que escrever não adianta: no lugar da caixa, o motivo e como resolver. */
const BARRADO: Partial<Record<Bloqueio, { texto: string; botao: string; href?: (id: string) => string }>> = {
  conversa_parada: { texto: "Conversa parada. Ninguém escreve para este negócio, nem o bot, até você retomar.", botao: "Retomar conversa" },
  descartado: { texto: "Negócio descartado. Para conversar, volte a etapa dele na ficha.", botao: "Abrir ficha", href: (id) => `/negocios/${id}` },
  sem_whatsapp: { texto: "Este negócio não tem WhatsApp. Complete o número na ficha.", botao: "Abrir ficha", href: (id) => `/negocios/${id}` },
  modo_teste: { texto: "Modo teste ligado: só sai mensagem para os números de teste.", botao: "Abrir Travas", href: () => "/travas" },
};
function EnvioParado({ id, motivo }: { id: string; motivo: Bloqueio }) {
  const b = BARRADO[motivo]!;
  return (
    <div className="shrink-0 border-t bg-card px-4 pt-3 pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))]">
      <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="min-w-0 flex-1 basis-64 text-foreground/80">{b.texto}</p>
        {b.href ? (
          <BotaoLink href={b.href(id)} variant="outline">
            {b.botao}
          </BotaoLink>
        ) : (
          <form action={pausarConversa.bind(null, id, false)}>
            <Enviar>
              <PlayIcon data-icon="inline-start" />
              {b.botao}
            </Enviar>
          </form>
        )}
      </div>
    </div>
  );
}

function ListaVazia({ busca, fora, f, semWhatsapp }: { busca: string; fora: boolean; f: string; semWhatsapp: boolean }) {
  if (busca) return <Vazio dentro titulo={`Nada encontrado com "${busca}"`} texto="A busca olha o nome e o número." />;
  if (fora) return <Vazio dentro titulo="Nada fora da esteira" texto="Mensagem de número que não está na esteira aparece aqui." />;
  if (f === "novas") return <Vazio dentro titulo="Ninguém esperando" texto="Quando alguém responder, aparece aqui." />;
  if (f === "paradas") return <Vazio dentro titulo="Nenhuma conversa parada" />;
  return (
    <Vazio
      dentro
      titulo="Nenhuma conversa ainda"
      texto={semWhatsapp ? "Ligue o WhatsApp para mandar e receber mensagens por aqui." : "Quem responder às suas mensagens aparece aqui."}
      acao={semWhatsapp && <BotaoLink href="/conexoes?g=whatsapp">Ligar o WhatsApp</BotaoLink>}
    />
  );
}

/** Botão do WhatsApp: discreto quando está ligado, vermelho quando mensagem nenhuma sai. */
function AjustesWhatsapp({ s, conectado }: { s: Awaited<ReturnType<typeof situacaoWhatsapp>>; conectado: boolean }) {
  const voltando = s.estado === "reconectando";
  return (
    <Gaveta
      variant={conectado ? "ghost" : "destructive"}
      size="sm"
      rotulo={
        <>
          <span className={cn("size-2 rounded-full", conectado ? "bg-success" : "bg-destructive")} aria-hidden />
          {NOME_CURTO[s.estado] ? (
            <>
              <span className="max-[359px]:hidden lg:hidden">{NOME_ESTADO[s.estado]}</span>
              <span className="hidden max-[359px]:inline lg:inline">{NOME_CURTO[s.estado]}</span>
            </>
          ) : (
            NOME_ESTADO[s.estado]
          )}
          {conectado && <span className="sr-only">conectado</span>}
        </>
      }
      titulo="WhatsApp"
      descricao={conectado ? `Conectado${s.numero ? ` no número ${numeroLegivel(s.numero) || s.numero}` : ""}.` : "Enquanto não conectar, nenhuma mensagem chega nem sai."}
    >
      <div className="flex flex-col items-start gap-4">
        {s.detalhe && !conectado && <p className="text-foreground/80 wrap-anywhere">{s.detalhe}</p>}
        {voltando && <p className="text-foreground/80">Caiu e está voltando sozinho. Costuma levar menos de um minuto. Se demorar, desconecte e leia um QR code novo.</p>}
        {s.estado === "aguardando_qr" && !s.qr && <p className="text-foreground/80">O código está sendo criado. Aparece aqui em alguns segundos.</p>}
        {s.qr && (
          <>
            <p className="text-foreground/80">No celular, abra o WhatsApp, toque em Aparelhos conectados, depois em Conectar aparelho, e aponte para o código.</p>
            {/* Fundo branco nos dois temas: no escuro, a câmera não lê o código sem ele. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.qr} alt="QR code do WhatsApp" width={280} height={280} className="rounded-lg border bg-white p-3" />
          </>
        )}
        {s.estado === "sem_configuracao" ? (
          <BotaoLink href="/conexoes?g=whatsapp">Escolher como ligar</BotaoLink>
        ) : conectado || voltando ? (
          <Confirmar acao={desconectarWhatsapp} titulo="Desconectar o WhatsApp?" aviso="O bot para de receber e de responder até você ler um QR code novo." sim="Desconectar" size="default">
            Desconectar este número
          </Confirmar>
        ) : s.estado !== "fora_do_ar" ? (
          <Form acao={conectarWhatsapp} respostaAqui>
            <Enviar pendente="Pedindo o código…">{s.qr ? "Gerar outro código" : "Mostrar o QR code"}</Enviar>
          </Form>
        ) : null}
        <Link href="/conexoes?g=whatsapp" className="link">
          Abrir em Conexões
        </Link>
      </div>
    </Gaveta>
  );
}

const MODOS_IA = [
  { valor: "desligado", rotulo: "Não responde sozinha", dica: "Escreve só quando você pedir, em Sugerir." },
  { valor: "rascunho", rotulo: "Deixa um rascunho", dica: "Escreve a resposta e espera você aprovar." },
  { valor: "automatico", rotulo: "Responde sozinha", dica: "A qualquer hora, respeitando as Travas e a Lista negra." },
];
const VOZ_IA = [
  { valor: "nunca", rotulo: "Nunca, só texto" },
  { valor: "espelhar", rotulo: "Quando o cliente mandar áudio" },
  { valor: "sempre", rotulo: "Sempre" },
];

function AjustesIa({ ia, hoje, modo, instrucoes, vozIa, temVoz, botLigado }: { ia: string | null; hoje: number; modo: string; instrucoes: string; vozIa: string; temVoz: boolean; botLigado: boolean }) {
  return (
    <Gaveta variant="ghost" size="sm" rotulo="IA" nome="Ajustes da IA" titulo="IA nas conversas" largura={540} descricao={ia ? `Escreve com ${NOME_IA[ia] ?? ia}. Hoje escreveu ${hoje} ${hoje === 1 ? "mensagem" : "mensagens"}.` : "Nenhuma IA ligada ainda."}>
      {!ia ? (
        <div className="flex flex-col items-start gap-4">
          <p className="text-foreground/80">Ligue o Claude, o ChatGPT, o Gemini ou outra IA e ela sugere respostas no tom da conversa.</p>
          <BotaoLink href="/conexoes?g=ia">Ligar uma IA</BotaoLink>
        </div>
      ) : (
        <Form acao={salvarIa} fecharAoSalvar>
          {botLigado ? (
            <p className="text-foreground/80">
              Quem responde os clientes é o{" "}
              <Link href="/bot" className="link">
                Bot
              </Link>
              . Aqui você ajusta só o que a IA escreve quando você pede.
              <input type="hidden" name="modo" value={modo} />
            </p>
          ) : (
            <FieldSet>
              <FieldLegend variant="label">Quando um cliente responde</FieldLegend>
              <Alternativas name="modo" padrao={modo} opcoes={MODOS_IA} aria-label="Quando um cliente responde" />
            </FieldSet>
          )}
          <Campo rotulo="O que você vende e como a IA deve falar" dica="Preço, prazo, o que pode prometer e para onde levar a conversa.">
            <Textarea name="instrucoes" className="min-h-36" defaultValue={instrucoes} placeholder="Ex.: Faço site com agendamento para clínicas por R$ 1.200, no ar em 7 dias. Leve para uma ligação de 10 minutos. Não dê desconto." />
          </Campo>
          <Campo rotulo="Responder em áudio" dica={temVoz ? "Usa a voz ligada em Conexões." : "Para usar, ligue uma voz em Conexões."}>
            <Escolha name="voz" padrao={vozIa} desligada={!temVoz} opcoes={VOZ_IA} />
          </Campo>
          <Enviar>Salvar</Enviar>
        </Form>
      )}
    </Gaveta>
  );
}
