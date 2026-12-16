import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { ligarBot, ligarFollowup, ligarProspeccao, salvarBot, salvarRoteiro } from "@/acoes/bot";
import { Enviar, Form } from "@/components/cliente";
import { Dias } from "@/components/dias";
import { Expansivel } from "@/components/gaveta";
import { Interruptor } from "@/components/interruptor";
import { Cabecalho, Caixa, Campo, dataHora, Linha, quando, Vazio } from "@/components/blocos";
import { CHAVE_PROMPT, configBot, type ConfigBot } from "@/lib/bot/config";
import { ativo, configConversa } from "@/lib/config";
import { db } from "@/lib/db";
import { diasPorExtenso } from "@/lib/dias";
import { NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { numeroLegivel } from "@/lib/telefone";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const metadata = { title: "Bot" };
export const dynamic = "force-dynamic";

const ABAS = [
  { id: "ajustes", nome: "Ajustes" },
  { id: "roteiros", nome: "Roteiros" },
  { id: "conversas", nome: "Conversas" },
] as const;

const POR_VEZ = 20;

export default async function PaginaBot({ searchParams }: { searchParams: Promise<{ ver?: string; n?: string }> }) {
  const { ver, n } = await searchParams;
  const aba = ABAS.find((a) => a.id === ver)?.id ?? "ajustes";
  const cfg = await configBot();
  return (
    <div className="max-w-[720px]">
      <Cabecalho titulo="Bot" />

      <section className="caixa lista mb-6">
        <Linha
          titulo={cfg.ligado ? "Ligado" : "Desligado"}
          texto={cfg.ligado ? "Responde no WhatsApp com o roteiro, chama você quando precisa e move o negócio na esteira." : "As mensagens chegam, mas ninguém responde."}
        >
          <Interruptor ligado={cfg.ligado} acao={ligarBot} rotulo="Bot" />
        </Linha>
        <Suspense fallback={<p className="px-4 py-3 text-muted-foreground sm:px-5">Conferindo WhatsApp, IA e roteiros…</p>}>
          <Preparo cfg={cfg} />
        </Suspense>
      </section>

      <nav className="segmento mb-6" aria-label="O que mostrar">
        {ABAS.map((a) => (
          <Link key={a.id} href={a.id === "ajustes" ? "/bot" : `/bot?ver=${a.id}`} aria-current={a.id === aba ? "page" : undefined}>
            {a.nome}
          </Link>
        ))}
      </nav>

      {aba === "ajustes" && <Ajustes cfg={cfg} />}
      {aba === "roteiros" && <Roteiros />}
      {aba === "conversas" && <Conversas quantas={Math.max(POR_VEZ, Math.min(400, Number(n) || 0))} />}
    </div>
  );
}

/** O que falta para o bot trabalhar, cada coisa com o caminho para resolver. O que está pronto vira uma linha só. */
async function Preparo({ cfg }: { cfg: ConfigBot }) {
  const [cc, ia, checkout, wa, sites] = await Promise.all([
    configConversa(),
    ativo("ia"),
    ativo("checkout"),
    situacaoWhatsapp(),
    db.config.findUnique({ where: { chave: CHAVE_PROMPT.sites } }),
  ]);
  const falta: { texto: ReactNode; href: string; botao: string; cor: string }[] = [];
  const pronto: string[] = [];

  if (wa.estado === "conectado") pronto.push("WhatsApp");
  else if (wa.estado === "sem_configuracao") falta.push({ texto: "Falta ligar o WhatsApp.", href: "/conexoes?g=whatsapp", botao: "Ligar", cor: "bg-destructive" });
  else if (wa.estado === "fora_do_ar") falta.push({ texto: "O programa do WhatsApp não responde: nada entra nem sai.", href: "/conexoes?g=whatsapp", botao: "Conferir", cor: "bg-destructive" });
  else falta.push({ texto: wa.estado === "reconectando" ? "O WhatsApp está reconectando." : "O WhatsApp está desconectado. Leia o QR code com o celular.", href: "/conversas", botao: "Conectar", cor: wa.estado === "reconectando" ? "bg-warning" : "bg-destructive" });

  if (ia) pronto.push("IA");
  else falta.push({ texto: "Falta uma IA com chave: é ela que escreve as respostas.", href: "/conexoes?g=ia", botao: "Ligar", cor: "bg-destructive" });

  if ((sites?.valor.trim().length ?? 0) > 200) pronto.push("roteiro");
  else falta.push({ texto: "O roteiro de sites está vazio: o bot não sabe o que dizer.", href: "/bot?ver=roteiros", botao: "Escrever", cor: "bg-destructive" });

  if (cfg.numeroAlerta) pronto.push(`avisos para ${numeroLegivel(cfg.numeroAlerta)}`);
  else falta.push({ texto: "Falta o seu número: o bot não consegue chamar você.", href: "/bot#quem", botao: "Colocar", cor: "bg-destructive" });

  if (checkout) pronto.push("link de pagamento");
  else falta.push({ texto: "Sem um jeito de receber ligado, ele pede para você mandar o link de pagamento.", href: "/conexoes?g=checkout", botao: "Ligar", cor: "bg-warning" });

  if (cc.somenteTeste) {
    const [primeiro, ...resto] = cc.numerosTeste;
    const quem = resto.length ? `${numeroLegivel(primeiro)} e mais ${resto.length}` : numeroLegivel(primeiro);
    falta.push({ texto: primeiro ? `Modo teste ligado: só responde ${quem}.` : "Modo teste ligado sem nenhum número: ele não responde ninguém.", href: "/travas", botao: "Ver travas", cor: "bg-warning" });
  }

  return (
    <>
      {falta.map((x) => (
        <div key={x.href} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
          <span className={`ponto ${x.cor}`} aria-hidden />
          <p className="min-w-0 flex-1">{x.texto}</p>
          <Link href={x.href} className="btn btn-linha btn-sm">
            {x.botao}
          </Link>
        </div>
      ))}
      {pronto.length > 0 && <p className="px-4 py-3 text-muted-foreground sm:px-5">Pronto: {pronto.join(", ")}.</p>}
    </>
  );
}

const horas = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => de + i);

function Ajustes({ cfg }: { cfg: ConfigBot }) {
  const f = cfg.followup;
  return (
    <>
      <section className="mb-8">
        <h2 className="mb-2.5">O que ele começa sozinho</h2>
        <div className="caixa lista">
          <Expansivel
            dentro
            titulo="Retomadas"
            resumo={f.ligado ? `Chama de novo quem sumiu, depois de 1, 3 e 7 dias. Das ${f.horaInicio}h às ${f.horaFim}h, ${diasPorExtenso(f.dias)}.` : "Quem some não é chamado de novo."}
            acao="Ajustar"
            controle={<Interruptor ligado={f.ligado} acao={ligarFollowup} rotulo="Retomadas" />}
          >
            <Form acao={salvarBot} className="flex max-w-[420px] flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Das">
                  <select name="horaInicio" defaultValue={f.horaInicio} className="campo tabular-nums">
                    {horas(0, 23).map((h) => (
                      <option key={h} value={h}>
                        {h}h
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo rotulo="Às">
                  <select name="horaFim" defaultValue={f.horaFim} className="campo tabular-nums">
                    {horas(1, 24).map((h) => (
                      <option key={h} value={h}>
                        {h}h
                      </option>
                    ))}
                  </select>
                </Campo>
              </div>
              <Dias marcados={f.dias} domingo={7} />
              <Enviar className="btn btn-acao self-start">Salvar</Enviar>
            </Form>
          </Expansivel>
          <Linha
            titulo="Primeira mensagem para gente nova"
            texto={
              cfg.prospeccao.ligada ? (
                <>
                  Escreve para quem está em Prévia pronta, um por vez, no ritmo das{" "}
                  <Link href="/travas" className="link">
                    Travas
                  </Link>
                  .
                </>
              ) : (
                "Desligada: a primeira mensagem é sua. Quando a pessoa responde, o bot segue."
              )
            }
          >
            <Interruptor ligado={cfg.prospeccao.ligada} acao={ligarProspeccao} rotulo="Primeira mensagem para gente nova" />
          </Linha>
        </div>
      </section>

      <div id="quem" className="mb-8 scroll-mt-20">
        <Caixa titulo="Nomes e contato">
          <Form acao={salvarBot} className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome da assistente">
              <input name="nomeAssistente" maxLength={60} defaultValue={cfg.nomeAssistente} className="campo" />
            </Campo>
            <Campo rotulo="Empresa" dica="Vai no título do link de pagamento.">
              <input name="nomeEmpresa" maxLength={80} defaultValue={cfg.nomeEmpresa} className="campo" />
            </Campo>
            <Campo rotulo="Seu nome">
              <input name="nomeDono" maxLength={60} defaultValue={cfg.nomeDono} className="campo" />
            </Campo>
            <Campo rotulo="Seu WhatsApp para avisos" dica="Recebe pedidos de ajuda do bot, pagamentos e falhas.">
              <input name="numeroAlerta" type="tel" inputMode="tel" defaultValue={cfg.numeroAlerta ? numeroLegivel(cfg.numeroAlerta) : ""} className="campo tabular-nums" placeholder="(54) 99999-9999" />
            </Campo>
            <div className="sm:col-span-2">
              <Campo rotulo="Quando você responde pessoalmente">
                <input name="horarioDono" maxLength={120} defaultValue={cfg.horarioDono} className="campo" />
              </Campo>
            </div>
            <div className="sm:col-span-2">
              <Enviar className="btn btn-acao">Salvar</Enviar>
            </div>
          </Form>
        </Caixa>
      </div>

      <div className="mb-8 flex flex-col gap-3">
        <Expansivel titulo="Ritmo e números ignorados" resumo={`Espera ${cfg.esperaSeg} s para responder · sai por ${cfg.pausaHoras} h quando você assume`} acao="Ajustar">
          <Form acao={salvarBot} className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Esperar antes de responder (segundos)" dica="Junta mensagens mandadas em sequência.">
              <input name="esperaSeg" type="number" inputMode="numeric" min={5} max={120} required defaultValue={cfg.esperaSeg} className="campo tabular-nums" />
            </Campo>
            <Campo rotulo="Sair quando você assume (horas)" dica="Depois disso, ele volta a responder.">
              <input name="pausaHoras" type="number" inputMode="numeric" min={1} max={72} required defaultValue={cfg.pausaHoras} className="campo tabular-nums" />
            </Campo>
            <Campo rotulo="Máximo de respostas por hora" dica="Por conversa. Evita ficar falando com outro robô.">
              <input name="maxRespostasHora" type="number" inputMode="numeric" min={5} max={100} required defaultValue={cfg.maxRespostasHora} className="campo tabular-nums" />
            </Campo>
            <div className="sm:col-span-2">
              <Campo rotulo="Números que ele nunca responde" dica="Um por linha, com DDD: família, fornecedores.">
                <textarea name="ignorarNumeros" rows={3} inputMode="tel" className="campo tabular-nums" defaultValue={cfg.ignorarNumeros.map(numeroLegivel).join("\n")} />
              </Campo>
            </div>
            <div className="sm:col-span-2">
              <Enviar className="btn btn-acao">Salvar</Enviar>
            </div>
          </Form>
        </Expansivel>
        <Expansivel titulo="Assumir ou devolver pelo celular" resumo="Responder já tira o bot da conversa; #bot devolve" acao="Ver">
          <ul className="flex max-w-[60ch] list-disc flex-col gap-1.5 pl-5 text-foreground/80">
            <li>Respondeu no meio da conversa: o bot sai dela por {cfg.pausaHoras === 1 ? "1 hora" : `${cfg.pausaHoras} horas`}.</li>
            <li>
              Mande <strong className="font-medium">#bot</strong> na conversa do cliente para o bot voltar.
            </li>
            <li>Se foi você que chamou alguém novo, o bot não sai: quando a pessoa responder, ele segue.</li>
          </ul>
        </Expansivel>
      </div>
    </>
  );
}

async function Roteiros() {
  const prompts = await db.config.findMany({ where: { chave: { in: Object.values(CHAVE_PROMPT) } } });
  const texto = (k: string) => prompts.find((p) => p.chave === k)?.valor ?? "";
  const lista = [
    { id: "sites", nome: "Sites e marca", valor: texto(CHAVE_PROMPT.sites), vazio: "Vazio: o bot não sabe o que dizer" },
    { id: "encarte", nome: "Encarte para mercados", valor: texto(CHAVE_PROMPT.encarte), vazio: "Vazio: usa o de sites" },
  ] as const;
  return (
    <section>
      <p className="mb-4 text-foreground/80">O que o bot sabe e como conversa. Ele escolhe o roteiro pelo assunto e troca se perceber que é o outro.</p>
      <div className="flex flex-col gap-3">
        {lista.map((r) => (
          <Expansivel key={r.id} titulo={r.nome} resumo={r.valor.trim().split("\n")[0] || r.vazio} aberto={r.id === "sites"}>
            <Form acao={salvarRoteiro.bind(null, r.id)} className="flex flex-col gap-4">
              <textarea name="texto" rows={20} aria-label={`Roteiro: ${r.nome}`} className="campo leading-relaxed" defaultValue={r.valor} />
              <Enviar className="btn btn-acao self-start">Salvar roteiro</Enviar>
            </Form>
          </Expansivel>
        ))}
      </div>
    </section>
  );
}

const PARADO_DE_VEZ = 30 * 86_400_000;

async function Conversas({ quantas }: { quantas: number }) {
  const agora = new Date();
  const conversas = await db.conversaBot.findMany({
    orderBy: { atualizadoEm: "desc" },
    take: quantas + 1,
    include: { negocio: { select: { id: true, nome: true, etapa: true } } },
  });
  if (!conversas.length) return <Vazio titulo="Nenhuma conversa ainda" texto="Aparecem aqui as conversas que o bot responde ou começa." />;

  const estado = (c: (typeof conversas)[number]): [string, string] => {
    if (c.status === "encerrado") return ["", "Encerrada"];
    if (c.status === "pessoal") return ["", "Pessoal"];
    if (c.responderEm) return ["selo-info", "Respondendo"];
    if (c.pausadaAte && c.pausadaAte > agora) return ["selo-alerta", +c.pausadaAte - +agora > PARADO_DE_VEZ ? "Parado por você" : `Parado até ${dataHora(c.pausadaAte)}`];
    return c.status === "dono" ? ["selo-info", "Com você"] : ["selo-ok", "Com o bot"];
  };

  return (
    <>
      <ul className="caixa lista">
        {conversas.slice(0, quantas).map((c) => {
          const [cor, nome] = estado(c);
          const apoio = [
            NOME_ETAPA[c.negocio.etapa as Etapa] ?? c.negocio.etapa,
            c.roteiro === "encarte" ? "Encarte" : null,
            c.ultimaBotEm ? `bot falou ${quando(c.ultimaBotEm)}` : "bot ainda não falou",
            c.followups ? (c.followups === 1 ? "1\u00a0retomada" : `${c.followups}\u00a0retomadas`) : null,
          ].filter(Boolean);
          const motivo = c.aviso ?? (cor === "selo-alerta" ? c.pausaMotivo : null);
          return (
            <li key={c.id}>
              <Link href={`/conversas?n=${c.negocio.id}`} className="linha-clicavel flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3 focus-visible:outline-offset-[-2px] sm:px-5">
                <span className="min-w-0 flex-1 basis-[220px]">
                  <span className="block font-medium wrap-anywhere">{c.negocio.nome}</span>
                  <span className="block text-muted-foreground">{apoio.join(" · ")}</span>
                  {motivo && <span className="block text-warning wrap-anywhere">{motivo}</span>}
                </span>
                <span className={`selo ${cor}`}>{nome}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {conversas.length > quantas && (
        <div className="mt-4 flex justify-center">
          <Link href={`/bot?ver=conversas&n=${quantas + POR_VEZ}`} scroll={false} className="btn btn-linha">
            Mostrar mais
          </Link>
        </div>
      )}
    </>
  );
}
