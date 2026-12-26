import Link from "next/link";
import { Suspense } from "react";

import { ligarBot, ligarFollowup, ligarProspeccao, salvarBot, salvarRoteiro } from "@/acoes/bot";
import { Abas } from "@/components/abas";
import { BotaoLink, Cabecalho, Caixa, Campo, dataHora, Linha, Lista, quando, Secao, Situacao, Vazio, type TomPonto } from "@/components/blocos";
import { Enviar, Form } from "@/components/cliente";
import { Cod } from "@/components/codigo";
import { Dias } from "@/components/dias";
import { Escolha } from "@/components/escolhas";
import { Expansivel } from "@/components/gaveta";
import { Interruptor } from "@/components/interruptor";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Item, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Textarea } from "@/components/ui/textarea";
import { CHAVE_PROMPT, configBot, type ConfigBot } from "@/lib/bot/config";
import { ativo, configConversa } from "@/lib/config";
import { db } from "@/lib/db";
import { diasPorExtenso } from "@/lib/dias";
import { NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { exigirUsuario } from "@/lib/sessao";
import { numeroLegivel } from "@/lib/telefone";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const metadata = { title: "Bot" };
export const dynamic = "force-dynamic";

const ABAS = [
  { id: "ajustes", rotulo: "Ajustes", href: "/bot" },
  { id: "roteiros", rotulo: "Roteiros", href: "/bot?ver=roteiros" },
  { id: "conversas", rotulo: "Conversas", href: "/bot?ver=conversas" },
];

const POR_VEZ = 20;

export default async function PaginaBot({ searchParams }: { searchParams: Promise<{ ver?: string; n?: string }> }) {
  await exigirUsuario();
  const { ver, n } = await searchParams;
  const aba = ABAS.find((a) => a.id === ver)?.id ?? "ajustes";
  const cfg = await configBot();
  return (
    <div className="max-w-180">
      <Cabecalho titulo="Bot" />

      <Lista className="mb-6">
        <Linha titulo={cfg.ligado ? "Ligado" : "Desligado"} texto={cfg.ligado ? "Responde no WhatsApp com o roteiro, chama você quando precisa e move o negócio na esteira." : "As mensagens chegam, mas ninguém responde."}>
          <Interruptor ligado={cfg.ligado} acao={ligarBot} rotulo="Bot" />
        </Linha>
        <Suspense fallback={<Situacao tom="esperando">Conferindo WhatsApp, IA e roteiros…</Situacao>}>
          <Preparo cfg={cfg} />
        </Suspense>
      </Lista>

      <Abas nome="O que mostrar" itens={ABAS} atual={aba} className="mb-6" />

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
  const falta: { texto: string; href: string; botao: string; tom: TomPonto }[] = [];
  const pronto: string[] = [];

  if (wa.estado === "conectado") pronto.push("WhatsApp");
  else if (wa.estado === "sem_configuracao") falta.push({ texto: "Falta ligar o WhatsApp.", href: "/conexoes?g=whatsapp", botao: "Ligar", tom: "erro" });
  else if (wa.estado === "fora_do_ar") falta.push({ texto: "O programa do WhatsApp não responde: nada entra nem sai.", href: "/conexoes?g=whatsapp", botao: "Conferir", tom: "erro" });
  else falta.push({ texto: wa.estado === "reconectando" ? "O WhatsApp está reconectando." : "O WhatsApp está desconectado. Leia o QR code com o celular.", href: "/conversas", botao: "Conectar", tom: wa.estado === "reconectando" ? "alerta" : "erro" });

  if (ia) pronto.push("IA");
  else falta.push({ texto: "Falta uma IA com chave: é ela que escreve as respostas.", href: "/conexoes?g=ia", botao: "Ligar", tom: "erro" });

  if ((sites?.valor.trim().length ?? 0) > 200) pronto.push("roteiro");
  else falta.push({ texto: "O roteiro de sites está vazio: o bot não sabe o que dizer.", href: "/bot?ver=roteiros", botao: "Escrever", tom: "erro" });

  if (cfg.numeroAlerta) pronto.push(`avisos para ${numeroLegivel(cfg.numeroAlerta)}`);
  else falta.push({ texto: "Falta o seu número: o bot não consegue chamar você.", href: "/bot#quem", botao: "Colocar", tom: "erro" });

  if (checkout) pronto.push("link de pagamento");
  else falta.push({ texto: "Sem um jeito de receber ligado, ele pede para você mandar o link de pagamento.", href: "/conexoes?g=checkout", botao: "Ligar", tom: "alerta" });

  if (cc.somenteTeste) {
    const [primeiro, ...resto] = cc.numerosTeste;
    const quem = resto.length ? `${numeroLegivel(primeiro)} e mais ${resto.length}` : numeroLegivel(primeiro);
    falta.push({ texto: primeiro ? `Modo teste ligado: só responde ${quem}.` : "Modo teste ligado sem nenhum número: ele não responde ninguém.", href: "/travas", botao: "Ver travas", tom: "alerta" });
  }

  return (
    <>
      {falta.map((x) => (
        <Situacao
          key={x.href}
          tom={x.tom}
          acao={
            <BotaoLink href={x.href} variant="outline" size="sm">
              {x.botao}
            </BotaoLink>
          }
        >
          {x.texto}
        </Situacao>
      ))}
      {pronto.length > 0 && <Situacao tom="ok">Pronto: {pronto.join(", ")}.</Situacao>}
    </>
  );
}

const horas = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => ({ valor: String(de + i), rotulo: `${de + i}h` }));

function Ajustes({ cfg }: { cfg: ConfigBot }) {
  const f = cfg.followup;
  return (
    <div className="flex flex-col gap-8">
      <Secao titulo="O que ele começa sozinho">
        <Lista>
          <Expansivel
            dentro
            titulo="Retomadas"
            resumo={f.ligado ? `Chama de novo quem sumiu, depois de 1, 3 e 7 dias. Das ${f.horaInicio}h às ${f.horaFim}h, ${diasPorExtenso(f.dias)}.` : "Quem some não é chamado de novo."}
            acao="Ajustar"
            controle={<Interruptor ligado={f.ligado} acao={ligarFollowup} rotulo="Retomadas" />}
          >
            <Form acao={salvarBot} className="max-w-105">
              <div className="grid grid-cols-2 gap-4">
                <Campo rotulo="Das">
                  <Escolha name="horaInicio" padrao={String(f.horaInicio)} opcoes={horas(0, 23)} />
                </Campo>
                <Campo rotulo="Às">
                  <Escolha name="horaFim" padrao={String(f.horaFim)} opcoes={horas(1, 24)} />
                </Campo>
              </div>
              <Dias marcados={f.dias} domingo={7} />
              <Enviar>Salvar</Enviar>
            </Form>
          </Expansivel>
          <Linha
            titulo="Primeira mensagem para gente nova"
            texto={
              cfg.prospeccao.ligada ? (
                <>
                  Escreve para quem está em Prévia pronta, um por vez, no ritmo das <Link href="/travas">Travas</Link>.
                </>
              ) : (
                "Desligada: a primeira mensagem é sua. Quando a pessoa responde, o bot segue."
              )
            }
          >
            <Interruptor ligado={cfg.prospeccao.ligada} acao={ligarProspeccao} rotulo="Primeira mensagem para gente nova" />
          </Linha>
        </Lista>
      </Secao>

      <div id="quem" className="scroll-mt-20">
        <Caixa titulo="Nomes e contato">
          <Form acao={salvarBot}>
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <Campo rotulo="Nome da assistente">
                <Input name="nomeAssistente" maxLength={60} defaultValue={cfg.nomeAssistente} />
              </Campo>
              <Campo rotulo="Empresa" dica="Vai no título do link de pagamento.">
                <Input name="nomeEmpresa" maxLength={80} defaultValue={cfg.nomeEmpresa} />
              </Campo>
              <Campo rotulo="Seu nome">
                <Input name="nomeDono" maxLength={60} defaultValue={cfg.nomeDono} />
              </Campo>
              <Campo rotulo="Seu WhatsApp para avisos" dica="Recebe pedidos de ajuda do bot, pagamentos e falhas.">
                <Input name="numeroAlerta" type="tel" inputMode="tel" defaultValue={cfg.numeroAlerta ? numeroLegivel(cfg.numeroAlerta) : ""} className="tabular-nums" placeholder="(54) 99999-9999" />
              </Campo>
              <Campo rotulo="Quando você responde pessoalmente" className="sm:col-span-2">
                <Input name="horarioDono" maxLength={120} defaultValue={cfg.horarioDono} />
              </Campo>
            </div>
            <Enviar>Salvar</Enviar>
          </Form>
        </Caixa>
      </div>

      <Lista>
        <Expansivel dentro titulo="Ritmo e números ignorados" resumo={`Espera ${cfg.esperaSeg} s para responder. Sai por ${cfg.pausaHoras} h quando você assume.`} acao="Ajustar">
          <Form acao={salvarBot}>
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <Campo rotulo="Esperar antes de responder (segundos)" dica="Junta mensagens mandadas em sequência.">
                <Input name="esperaSeg" type="number" inputMode="numeric" min={5} max={120} required defaultValue={cfg.esperaSeg} className="tabular-nums" />
              </Campo>
              <Campo rotulo="Sair quando você assume (horas)" dica="Depois disso, ele volta a responder.">
                <Input name="pausaHoras" type="number" inputMode="numeric" min={1} max={72} required defaultValue={cfg.pausaHoras} className="tabular-nums" />
              </Campo>
              <Campo rotulo="Máximo de respostas por hora" dica="Por conversa. Evita ficar falando com outro robô.">
                <Input name="maxRespostasHora" type="number" inputMode="numeric" min={5} max={100} required defaultValue={cfg.maxRespostasHora} className="tabular-nums" />
              </Campo>
              <Campo rotulo="Números que ele nunca responde" dica="Um por linha, com DDD: família, fornecedores." className="sm:col-span-2">
                <Textarea name="ignorarNumeros" inputMode="tel" className="min-h-24 tabular-nums" defaultValue={cfg.ignorarNumeros.map(numeroLegivel).join("\n")} />
              </Campo>
            </div>
            <Enviar>Salvar</Enviar>
          </Form>
        </Expansivel>
        <Expansivel dentro titulo="Assumir ou devolver pelo celular" resumo="Responder já tira o bot da conversa; #bot devolve." acao="Ver">
          <ul className="flex max-w-140 list-disc flex-col gap-1.5 pl-5 text-foreground/80">
            <li>Respondeu no meio da conversa: o bot sai dela por {cfg.pausaHoras === 1 ? "1 hora" : `${cfg.pausaHoras} horas`}.</li>
            <li>
              Mande <Cod>#bot</Cod> na conversa do cliente para o bot voltar.
            </li>
            <li>Se foi você que chamou alguém novo, o bot não sai: quando a pessoa responder, ele segue.</li>
          </ul>
        </Expansivel>
      </Lista>
    </div>
  );
}

async function Roteiros() {
  const prompts = await db.config.findMany({ where: { chave: { in: Object.values(CHAVE_PROMPT) } } });
  const texto = (k: string) => prompts.find((p) => p.chave === k)?.valor ?? "";
  const lista = [
    { id: "sites", nome: "Sites e marca", valor: texto(CHAVE_PROMPT.sites), vazio: "Vazio: o bot não sabe o que dizer." },
    { id: "encarte", nome: "Encarte para mercados", valor: texto(CHAVE_PROMPT.encarte), vazio: "Vazio: usa o de sites." },
  ] as const;
  return (
    <section className="flex flex-col gap-4" aria-label="Roteiros">
      <p className="max-w-160 text-muted-foreground">O que o bot sabe e como conversa. Ele escolhe o roteiro pelo assunto e troca se perceber que é o outro.</p>
      <Lista>
        {lista.map((r) => (
          <Expansivel key={r.id} dentro titulo={r.nome} resumo={<span className="line-clamp-2">{r.valor.trim().split("\n")[0] || r.vazio}</span>} aberto={r.id === "sites"}>
            <Form acao={salvarRoteiro.bind(null, r.id)}>
              <Textarea name="texto" aria-label={`Roteiro: ${r.nome}`} className="h-120 field-sizing-fixed leading-relaxed" defaultValue={r.valor} />
              <Enviar>Salvar roteiro</Enviar>
            </Form>
          </Expansivel>
        ))}
      </Lista>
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

  const estado = (c: (typeof conversas)[number]): ["secondary" | "info" | "success" | "warning", string] => {
    if (c.status === "encerrado") return ["secondary", "Encerrada"];
    if (c.status === "pessoal") return ["secondary", "Pessoal"];
    if (c.responderEm) return ["info", "Respondendo"];
    if (c.pausadaAte && c.pausadaAte > agora) return ["warning", +c.pausadaAte - +agora > PARADO_DE_VEZ ? "Parado por você" : `Parado até ${dataHora(c.pausadaAte)}`];
    return c.status === "dono" ? ["info", "Com você"] : ["success", "Com o bot"];
  };

  return (
    <div className="flex flex-col gap-4">
      <Lista>
        {conversas.slice(0, quantas).map((c) => {
          const [tom, nome] = estado(c);
          const apoio = [
            NOME_ETAPA[c.negocio.etapa as Etapa] ?? c.negocio.etapa,
            c.roteiro === "encarte" ? "Encarte" : null,
            c.ultimaBotEm ? `bot falou ${quando(c.ultimaBotEm)}` : "bot ainda não falou",
            c.followups ? (c.followups === 1 ? "1\u00a0retomada" : `${c.followups}\u00a0retomadas`) : null,
          ].filter(Boolean);
          const motivo = c.aviso ?? (tom === "warning" ? c.pausaMotivo : null);
          return (
            <div key={c.id} role="listitem">
              <Item variant="row" render={<Link href={`/conversas?n=${c.negocio.id}`} />} className="grid grid-cols-[minmax(0,1fr)_auto] content-center gap-x-4 gap-y-0.5">
                <ItemTitle>{c.negocio.nome}</ItemTitle>
                <Badge variant={tom} className="sm:row-span-2 sm:self-center">
                  {nome}
                </Badge>
                <ItemDescription className="max-sm:col-span-2">{apoio.join(" · ")}</ItemDescription>
                {motivo && <ItemDescription className="col-span-2 text-warning">{motivo}</ItemDescription>}
              </Item>
            </div>
          );
        })}
      </Lista>
      {conversas.length > quantas && (
        <BotaoLink href={`/bot?ver=conversas&n=${quantas + POR_VEZ}`} scroll={false} variant="outline" className="self-center">
          Mostrar mais
        </BotaoLink>
      )}
    </div>
  );
}
