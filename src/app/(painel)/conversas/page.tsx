import { ArrowLeft, Mic, Pause, Play, SquareArrowOutUpRight, UserPlus } from "lucide-react";
import Link from "next/link";

import { apagarAvulsa, enviarNaAvulsa, salvarIa, virarNegocio } from "@/acoes/conversas";
import { conectarWhatsapp, desconectarWhatsapp, enviarDoPainel, pausarConversa } from "@/acoes/operacao";
import { BuscaViva } from "@/components/busca-viva";
import { AoMudar, Atualizar, Confirmar, Enviar, Form } from "@/components/cliente";
import { BaixarConta, Escrever, RolarFim, Saindo } from "@/components/conversa";
import { Gaveta } from "@/components/gaveta";
import { Avatar, Campo, SeloEtapa, Vazio } from "@/components/ui";
import { hora, Linha, mesmoDia, Selo, type Item, type MsgTela } from "@/components/whatsapp";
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
        include: { eventos: { where: { tipo: { in: [...TIPOS, "NOTA", "RASCUNHO_IA"] } }, orderBy: { criadoEm: "asc" } }, previas: { where: { status: { not: "DESCARTADA" }, aConferir: false }, orderBy: { criadoEm: "desc" }, take: 1 } },
      })
    : null;
  const avulsa = !conversa && avulsaId ? await db.conversaAvulsa.findUnique({ where: { id: avulsaId }, include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 500 } } }) : null;
  const [envio, base] = conversa ? await Promise.all([situacaoEnvio(conversa.id, true), enderecoPublico()]) : [null, ""];
  const conectado = s.estado === "conectado";
  const aberta = !!(conversa || avulsa);

  const itensNegocio: Item[] = conversa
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
  const ultimos = (itens: Item[]) => itens.slice(-30).map((x) => x.id);
  const nomeAvulsa = avulsa ? avulsa.nome || numeroLegivel(avulsa.telefone) || avulsa.jid.split("@")[0] : "";
  const previa = conversa?.previas[0];

  const filtros = [
    { href: "/conversas", nome: "Todas", aqui: !fora && f === "todas" },
    { href: "/conversas?f=novas", nome: "Esperando", conta: esperando.length, aqui: !fora && f === "novas" },
    { href: "/conversas?f=paradas", nome: "Paradas", aqui: !fora && f === "paradas" },
    { href: "/conversas?ver=todas", nome: "Fora da esteira", conta: foraNovas, aqui: fora },
  ];
  const aviso = cfg.somenteTeste
    ? `Modo teste: só envia para ${cfg.numerosTeste.length ? `${cfg.numerosTeste.length} ${cfg.numerosTeste.length === 1 ? "número" : "números"} de teste` : "números de teste, e nenhum está cadastrado"}.`
    : cfg.pausado
      ? bot.ligado
        ? "Primeiras mensagens pausadas. O bot segue respondendo."
        : "Envio automático pausado."
      : null;

  return (
    <div data-conversas className="grid h-full lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
      {s.estado !== "sem_configuracao" && <Atualizar segundos={s.estado === "aguardando_qr" || s.estado === "reconectando" ? 4 : 20} />}
      {conectado && <AoMudar url="/api/conversas/marca" marca={marca} />}
      {marcou > 0 && <BaixarConta key={selecionado} />}

      <section aria-label="Lista de conversas" className={`min-h-0 flex-col border-linha bg-superficie lg:flex lg:border-r ${aberta ? "hidden" : "flex"}`}>
        <div className="shrink-0 border-b border-linha px-4 pb-2 pt-4">
          <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
            <h1 className="flex-1 text-[22px] leading-9">Conversas</h1>
            <AjustesWhatsapp s={s} conectado={conectado} />
            <AjustesIa ia={ia} hoje={iaHoje} modo={agente.modo} instrucoes={agente.instrucoes} vozIa={agente.voz} temVoz={!!voz} botLigado={bot.ligado} />
          </div>
          <BuscaViva rotulo="Buscar nome ou número" className="mt-2" />
          <nav className="abas -mx-2 mt-2" aria-label="Filtro">
            {filtros.map((x) => (
              <Link key={x.nome} href={x.href} aria-current={x.aqui ? "true" : undefined}>
                {x.nome}
                {!!x.conta && <span className="num text-tinta-3">{x.conta}</span>}
              </Link>
            ))}
          </nav>
        </div>
        {aviso && (
          <p className="shrink-0 border-b border-linha px-4 py-2 text-[13px] text-tinta-2">
            {aviso}{" "}
            <Link href="/travas" className="link">
              Mudar
            </Link>
          </p>
        )}
        <ul className="rolagem min-h-0 flex-1 pb-[env(safe-area-inset-bottom,0px)]">
          {lista.map((x) => {
            const sel = x.id === (selecionado ?? avulsaId);
            const novo = x.naoLidas > 0;
            return (
              <li key={x.id}>
                <Link href={x.href} aria-current={sel ? "true" : undefined} className={`flex items-center gap-3 px-4 py-2.5 focus-visible:outline-offset-[-2px] ${sel ? "bg-realce" : "linha-clicavel"}`}>
                  <Avatar nome={x.nome} tamanho={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-[15px] ${novo ? "font-semibold" : "font-medium"}`}>{x.nome}</span>
                      <span className="num shrink-0 text-[12px] text-tinta-3">{mesmoDia(x.em, new Date()) ? hora(x.em) : x.em.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={`min-w-0 flex-1 truncate text-[14px] ${novo ? "text-tinta" : "text-tinta-3"}`}>
                        {x.rascunho ? (
                          <>
                            <span className="text-info">Rascunho:</span> {x.rascunho}
                          </>
                        ) : (
                          <>
                            {x.quem && `${x.quem}: `}
                            {x.audio && <Mic className="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" strokeWidth={1.8} aria-label="Áudio:" />}
                            {x.previa}
                          </>
                        )}
                      </span>
                      {x.pausada && <span className="selo">Parada</span>}
                      {novo && (
                        <span className="num grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-acao px-1.5 text-[12px] font-medium text-acao-texto">
                          {x.naoLidas}
                          <span className="sr-only"> não lidas</span>
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
          {!lista.length && (
            <li>
              <ListaVazia busca={busca} fora={fora} f={f} semWhatsapp={s.estado === "sem_configuracao"} />
            </li>
          )}
        </ul>
      </section>

      <section aria-label={conversa ? `Conversa com ${conversa.nome}` : avulsa ? `Conversa com ${nomeAvulsa}` : "Conversa"} data-conversa-aberta={aberta || undefined} className={`min-h-0 min-w-0 flex-col ${aberta ? "flex" : "hidden lg:flex"}`}>
        {conversa ? (
          <>
            <TopoConversa voltar={q()} nome={conversa.nome}>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[15px] font-medium leading-5">
                  <Link href={`/negocios/${conversa.id}`} className="hover:underline">
                    {conversa.nome}
                  </Link>
                </h2>
                <p className="flex items-center gap-2 text-[13px] text-tinta-3">
                  <span className="num truncate max-[359px]:hidden">{numeroLegivel(conversa.whatsapp) || "Sem número"}</span>
                  <SeloEtapa etapa={conversa.etapa} nome={NOME_ETAPA[conversa.etapa as Etapa] ?? conversa.etapa} />
                </p>
              </div>
              {!conversa.conversaPausada && (
                <form action={pausarConversa.bind(null, conversa.id, true)}>
                  <button className="btn btn-fantasma btn-sm max-sm:w-9 max-sm:px-0" title="Ninguém escreve para este negócio, nem o bot, até você retomar">
                    <Pause className="h-4 w-4" strokeWidth={1.8} aria-hidden />
                    <span className="max-sm:sr-only">Parar conversa</span>
                  </button>
                </form>
              )}
              <Link href={`/negocios/${conversa.id}`} className="btn btn-linha btn-sm max-sm:w-9 max-sm:px-0" title="Abrir a ficha do negócio">
                <SquareArrowOutUpRight className="h-4 w-4" strokeWidth={1.8} aria-hidden />
                <span className="max-sm:sr-only">Abrir ficha</span>
              </Link>
            </TopoConversa>
            <div data-mensagens className="rolagem-wa min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--wa-fundo)] px-3 py-4 sm:px-6">
              <div className="mx-auto flex min-h-full max-w-[820px] flex-col justify-end">
                {itensNegocio.length === 0 && <Selo>Nenhuma mensagem ainda. Mande a primeira.</Selo>}
                <Linha itens={itensNegocio} extra={rascunho ? <Rascunho key={rascunho.id} id={rascunho.id} texto={rascunho.texto} motivo={rascunho.transcricao} temVoz={!!voz} /> : null} />
                <Saindo key={`saindo-${conversa.id}`} conversa={conversa.id} autor={usuario.nome} antes={itensNegocio.at(-1)} registros={ultimos(itensNegocio)} />
                <RolarFim key={conversa.id} chave={String(conversa.eventos.length)} />
              </div>
            </div>
            {envio && !envio.pode && BARRADO[envio.motivo!] ? (
              <EnvioParado id={conversa.id} motivo={envio.motivo!} />
            ) : (
              <Escrever
                key={conversa.id}
                acao={enviarDoPainel.bind(null, conversa.id)}
                negocioId={conversa.id}
                temIa={!!ia}
                temVoz={!!voz}
                previa={previa ? previa.linkPublico || `${base}/p/${previa.slug}` : null}
              />
            )}
          </>
        ) : avulsa ? (
          <>
            <TopoConversa voltar={q()} nome={nomeAvulsa}>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[15px] font-medium leading-5">{nomeAvulsa}</h2>
                <p className="num truncate text-[13px] text-tinta-3">{numeroLegivel(avulsa.telefone) || avulsa.jid}</p>
              </div>
              <form action={apagarAvulsa.bind(null, avulsa.id)}>
                <Confirmar titulo={`Tirar ${nomeAvulsa} da lista?`} aviso="A conversa some daqui. No WhatsApp ela continua." sim="Tirar da lista" className="btn btn-fantasma btn-sm">
                  Tirar
                </Confirmar>
              </form>
              <Gaveta
                rotulo={
                  <>
                    <UserPlus className="h-4 w-4" strokeWidth={1.8} aria-hidden />
                    <span className="max-sm:sr-only">Pôr na esteira</span>
                  </>
                }
                icone={null}
                botao="btn btn-acao btn-sm"
                titulo="Pôr na esteira"
                descricao="Vira um negócio, com toda a conversa junto, e o bot pode responder."
              >
                <Form acao={virarNegocio.bind(null, avulsa.id)} className="flex flex-col gap-4">
                  <Campo rotulo="Nome do negócio">
                    <input name="nome" defaultValue={avulsa.nome ?? ""} className="campo" placeholder="Como o negócio se chama" />
                  </Campo>
                  <Enviar>Criar negócio</Enviar>
                </Form>
              </Gaveta>
            </TopoConversa>
            <div data-mensagens className="rolagem-wa min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--wa-fundo)] px-3 py-4 sm:px-6">
              <div className="mx-auto flex min-h-full max-w-[820px] flex-col justify-end">
                <Selo>Este número não está na esteira. Só você responde por aqui, o bot não entra.</Selo>
                <Linha itens={itensAvulsa} />
                <Saindo key={`saindo-${avulsa.id}`} conversa={avulsa.id} autor={null} antes={itensAvulsa.at(-1)} registros={ultimos(itensAvulsa)} />
                <RolarFim key={avulsa.id} chave={itensAvulsa.at(-1)?.id ?? ""} />
              </div>
            </div>
            <Escrever key={avulsa.id} acao={enviarNaAvulsa.bind(null, avulsa.id)} conversaId={avulsa.id} temVoz={!!voz} />
          </>
        ) : (
          <div className="m-auto max-w-[340px] px-6 text-center">
            <p className="text-[15px] font-medium">Escolha uma conversa</p>
            <p className="mt-1 text-[14px] text-tinta-3">{esperando.length ? `${esperando.length === 1 ? "Uma está" : `${esperando.length} estão`} esperando resposta.` : "Ninguém está esperando resposta."}</p>
          </div>
        )}
      </section>
    </div>
  );
}

function TopoConversa({ voltar, nome, children }: { voltar: string; nome: string; children: React.ReactNode }) {
  return (
    <header className="flex shrink-0 items-center gap-2.5 border-b border-linha bg-superficie px-3 pb-2.5 pt-[calc(10px+env(safe-area-inset-top,0px))] sm:px-4">
      <Link href={voltar} className="btn btn-fantasma btn-icone -ml-1.5 lg:hidden" aria-label="Voltar para a lista">
        <ArrowLeft className="h-5 w-5" strokeWidth={1.8} />
      </Link>
      <span className="max-sm:hidden">
        <Avatar nome={nome} tamanho={36} />
      </span>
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
    <div className="shrink-0 border-t border-linha bg-superficie px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3">
      <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="min-w-0 flex-1 basis-64 text-[14px] text-tinta-2">{b.texto}</p>
        {b.href ? (
          <Link href={b.href(id)} className="btn btn-linha">
            {b.botao}
          </Link>
        ) : (
          <form action={pausarConversa.bind(null, id, false)}>
            <button className="btn btn-acao">
              <Play className="h-4 w-4" strokeWidth={1.8} aria-hidden /> {b.botao}
            </button>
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
      acao={
        semWhatsapp ? (
          <Link href="/conexoes?g=whatsapp" className="btn btn-acao">
            Ligar o WhatsApp
          </Link>
        ) : undefined
      }
    />
  );
}

/** Botão do WhatsApp: discreto quando está ligado, vermelho quando mensagem nenhuma sai. */
function AjustesWhatsapp({ s, conectado }: { s: Awaited<ReturnType<typeof situacaoWhatsapp>>; conectado: boolean }) {
  const voltando = s.estado === "reconectando";
  return (
    <Gaveta
      icone={null}
      botao={`btn btn-sm ${conectado ? "btn-fantasma" : "bg-erro-suave text-erro"}`}
      rotulo={
        <>
          <span className={`ponto ${conectado ? "bg-ok" : "bg-erro"}`} aria-hidden />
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
        {s.detalhe && !conectado && <p className="text-[14px] text-tinta-2 [overflow-wrap:anywhere]">{s.detalhe}</p>}
        {voltando && <p className="text-[14px] text-tinta-2">Caiu e está voltando sozinho. Costuma levar menos de um minuto. Se demorar, desconecte e leia um QR code novo.</p>}
        {s.estado === "aguardando_qr" && !s.qr && <p className="text-[14px] text-tinta-2">O código está sendo criado. Aparece aqui em alguns segundos.</p>}
        {s.qr && (
          <>
            <p className="text-[14px] text-tinta-2">No celular, abra o WhatsApp, toque em Aparelhos conectados, depois em Conectar aparelho, e aponte para o código.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.qr} alt="QR code do WhatsApp" width={280} height={280} className="rounded-xl border border-linha bg-white p-3" />
          </>
        )}
        {s.estado === "sem_configuracao" ? (
          <Link href="/conexoes?g=whatsapp" className="btn btn-acao">
            Escolher como ligar
          </Link>
        ) : conectado || voltando ? (
          <form action={desconectarWhatsapp}>
            <Confirmar titulo="Desconectar o WhatsApp?" aviso="O bot para de receber e de responder até você ler um QR code novo." sim="Desconectar" className="btn btn-perigo">
              Desconectar este número
            </Confirmar>
          </form>
        ) : s.estado !== "fora_do_ar" ? (
          <Form acao={conectarWhatsapp}>
            <Enviar pendente="Pedindo o código…">{s.qr ? "Gerar outro código" : "Mostrar o QR code"}</Enviar>
          </Form>
        ) : null}
        <Link href="/conexoes?g=whatsapp" className="link text-[14px]">
          Abrir em Conexões
        </Link>
      </div>
    </Gaveta>
  );
}

const MODOS_IA = [
  { id: "desligado", t: "Não responde sozinha", d: "Escreve só quando você pedir, em Sugerir." },
  { id: "rascunho", t: "Deixa um rascunho", d: "Escreve a resposta e espera você aprovar." },
  { id: "automatico", t: "Responde sozinha", d: "A qualquer hora, respeitando as Travas e a Lista negra." },
];

function AjustesIa({ ia, hoje, modo, instrucoes, vozIa, temVoz, botLigado }: { ia: string | null; hoje: number; modo: string; instrucoes: string; vozIa: string; temVoz: boolean; botLigado: boolean }) {
  return (
    <Gaveta icone={null} botao="btn btn-fantasma btn-sm" rotulo="IA" nome="Ajustes da IA" titulo="IA nas conversas" largura={540} descricao={ia ? `Escreve com ${NOME_IA[ia] ?? ia}. Hoje escreveu ${hoje} ${hoje === 1 ? "mensagem" : "mensagens"}.` : "Nenhuma IA ligada ainda."}>
      {!ia ? (
        <div className="flex flex-col items-start gap-4">
          <p className="text-[14px] text-tinta-2">Ligue o Claude, o ChatGPT, o Gemini ou outra IA e ela sugere respostas no tom da conversa.</p>
          <Link href="/conexoes?g=ia" className="btn btn-acao">
            Ligar uma IA
          </Link>
        </div>
      ) : (
        <Form acao={salvarIa} fecharAoSalvar className="flex flex-col gap-5">
          {botLigado ? (
            <p className="text-[14px] text-tinta-2">
              Quem responde os clientes é o{" "}
              <Link href="/bot" className="link">
                Bot
              </Link>
              . Aqui você ajusta só o que a IA escreve quando você pede.
              <input type="hidden" name="modo" value={modo} />
            </p>
          ) : (
            <fieldset>
              <legend className="mb-1.5 text-[14px] font-medium">Quando um cliente responde</legend>
              <div className="caixa lista">
                {MODOS_IA.map((o) => (
                  <label key={o.id} className="flex cursor-pointer items-start gap-3 px-4 py-3 text-[14px]">
                    <input type="radio" name="modo" value={o.id} defaultChecked={modo === o.id} className="caixinha mt-0.5" />
                    <span>
                      <span className="font-medium">{o.t}</span>
                      <span className="block text-[13px] text-tinta-3">{o.d}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Campo rotulo="O que você vende e como a IA deve falar" dica="Preço, prazo, o que pode prometer e para onde levar a conversa.">
            <textarea name="instrucoes" rows={6} className="campo" defaultValue={instrucoes} placeholder="Ex.: Faço site com agendamento para clínicas por R$ 1.200, no ar em 7 dias. Leve para uma ligação de 10 minutos. Não dê desconto." />
          </Campo>
          <Campo rotulo="Responder em áudio" dica={temVoz ? "Usa a voz ligada em Conexões." : "Para usar, ligue uma voz em Conexões."}>
            <select name="voz" defaultValue={vozIa} disabled={!temVoz} className="campo">
              <option value="nunca">Nunca, só texto</option>
              <option value="espelhar">Quando o cliente mandar áudio</option>
              <option value="sempre">Sempre</option>
            </select>
          </Campo>
          <div>
            <Enviar>Salvar</Enviar>
          </div>
        </Form>
      )}
    </Gaveta>
  );
}
