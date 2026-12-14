import Link from "next/link";

import { ligarBot, ligarFollowup, ligarProspeccao, salvarBot, salvarRoteiro } from "@/acoes/bot";
import { Enviar, Form } from "@/components/cliente";
import { Interruptor } from "@/components/interruptor";
import { Cabecalho, Campo, quando } from "@/components/ui";
import { CHAVE_PROMPT, configBot } from "@/lib/bot/config";
import { ativo, configConversa } from "@/lib/config";
import { db } from "@/lib/db";
import { NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { numeroLegivel } from "@/lib/telefone";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const metadata = { title: "Bot" };
export const dynamic = "force-dynamic";

const DIAS = [
  [1, "seg"],
  [2, "ter"],
  [3, "qua"],
  [4, "qui"],
  [5, "sex"],
  [6, "sáb"],
  [7, "dom"],
] as const;

const STATUS: Record<string, string> = { ativo: "Conversando", dono: "Com você", encerrado: "Encerrada", pessoal: "Pessoal (calado)" };

function Item({ ok, titulo, texto }: { ok: boolean; titulo: string; texto: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-[14px]">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ok ? "bg-ok" : "bg-erro"}`} />
      <span>
        <span className="font-semibold">{titulo}</span> <span className="text-tinta-3">{texto}</span>
      </span>
    </li>
  );
}

export default async function PaginaBot() {
  const [cfg, cc, ia, checkout, wa, prompts, conversas] = await Promise.all([
    configBot(),
    configConversa(),
    ativo("ia"),
    ativo("checkout"),
    situacaoWhatsapp(),
    db.config.findMany({ where: { chave: { in: Object.values(CHAVE_PROMPT) } } }),
    db.conversaBot.findMany({ orderBy: { atualizadoEm: "desc" }, take: 40, include: { negocio: { select: { id: true, nome: true, whatsapp: true, etapa: true } } } }),
  ]);
  const prompt = (k: string) => prompts.find((p) => p.chave === k)?.valor ?? "";
  const sites = prompt(CHAVE_PROMPT.sites);
  const encarte = prompt(CHAVE_PROMPT.encarte);
  const agora = new Date();

  return (
    <>
      <Cabecalho
        sobre="Operação"
        titulo="Bot de atendimento"
        sub="Responde no WhatsApp como uma pessoa: junta as mensagens, pensa com o roteiro, revisa, manda em balões com digitando, chama você quando precisa e move o card na esteira."
        acoes={<Interruptor ligado={cfg.ligado} acao={ligarBot.bind(null, !cfg.ligado)} rotulo={cfg.ligado ? "Desligar o bot" : "Ligar o bot"} />}
      />

      <section className="caixa mb-8 p-5">
        <h2 className="mb-3 text-[17px]">{cfg.ligado ? "Ligado" : "Desligado: as mensagens chegam, mas ninguém responde"}</h2>
        <ul className="grid gap-2 md:grid-cols-2">
          <Item ok={wa.estado === "conectado"} titulo="WhatsApp" texto={wa.estado === "conectado" ? `conectado (${wa.provedor})` : <Link className="link" href="/conexoes">conecte em Conexões → WhatsApp</Link>} />
          <Item ok={!!ia} titulo="IA" texto={ia ? `${ia.id} · ${String(ia.valores.modelo ?? "")}` : <Link className="link" href="/conexoes">conecte em Conexões → IA (Gemini)</Link>} />
          <Item ok={sites.length > 200} titulo="Roteiros" texto={`sites ${sites.length ? `${sites.length.toLocaleString("pt-BR")} caracteres` : "vazio"} · encarte ${encarte.length ? `${encarte.length.toLocaleString("pt-BR")} caracteres` : "vazio (usa o de sites)"}`} />
          <Item ok={!!cfg.numeroAlerta} titulo="Avisos" texto={cfg.numeroAlerta ? `vão para ${numeroLegivel(cfg.numeroAlerta)}` : "sem número: o bot não consegue chamar você"} />
          <Item ok={!!checkout} titulo="Link de pagamento" texto={checkout ? `pelo ${checkout.id}` : <Link className="link" href="/conexoes">sem checkout: o bot avisa você para mandar o link</Link>} />
          <Item ok={!cc.somenteTeste} titulo="Modo teste" texto={cc.somenteTeste ? <>ligado: só responde {cc.numerosTeste.map(numeroLegivel).join(", ") || "ninguém"} (<Link className="link" href="/travas">Travas</Link>)</> : "desligado: responde todo mundo"} />
        </ul>
      </section>

      <div className="mb-10 grid gap-6 lg:grid-cols-2">
        <section className="caixa p-5">
          <h2 className="mb-4 text-[17px]">Quem é e como age</h2>
          <Form acao={salvarBot} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Nome da assistente">
                <input name="nomeAssistente" defaultValue={cfg.nomeAssistente} className="campo" />
              </Campo>
              <Campo rotulo="Seu nome">
                <input name="nomeDono" defaultValue={cfg.nomeDono} className="campo" />
              </Campo>
            </div>
            <Campo rotulo="Empresa" dica="Vai no título do link de pagamento.">
              <input name="nomeEmpresa" defaultValue={cfg.nomeEmpresa} className="campo" />
            </Campo>
            <Campo rotulo="Quando você responde pessoalmente">
              <input name="horarioDono" defaultValue={cfg.horarioDono} className="campo" />
            </Campo>
            <Campo rotulo="Seu WhatsApp para avisos" dica='Recebe "Atendimento precisa de você", pagamento recebido e falhas.'>
              <input name="numeroAlerta" defaultValue={cfg.numeroAlerta} className="campo num" placeholder="54 99999-9999" />
            </Campo>
            <div className="grid grid-cols-3 gap-3">
              <Campo rotulo="Espera (s)" dica="Junta mensagens em sequência.">
                <input name="esperaSeg" type="number" min={5} max={120} defaultValue={cfg.esperaSeg} className="campo num" />
              </Campo>
              <Campo rotulo="Pausa (h)" dica="Quando você assume.">
                <input name="pausaHoras" type="number" min={1} max={72} defaultValue={cfg.pausaHoras} className="campo num" />
              </Campo>
              <Campo rotulo="Máx. por hora" dica="Anti-loop.">
                <input name="maxRespostasHora" type="number" min={5} max={100} defaultValue={cfg.maxRespostasHora} className="campo num" />
              </Campo>
            </div>
            <Campo rotulo="Números que o bot nunca responde" dica="Um por linha (família, fornecedores).">
              <textarea name="ignorarNumeros" rows={2} className="campo num text-[14px]" defaultValue={cfg.ignorarNumeros.join("\n")} />
            </Campo>
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-semibold text-tinta-2">Retomadas (follow-up): dias e horário</legend>
              <div className="flex flex-wrap items-center gap-1.5">
                {DIAS.map(([n, d]) => (
                  <label key={d} className="cursor-pointer rounded-full border border-linha px-3 py-1 text-[13px] has-[:checked]:border-acao has-[:checked]:bg-acao has-[:checked]:text-acao-texto">
                    <input type="checkbox" name="dias" value={n} defaultChecked={cfg.followup.dias.includes(n)} className="sr-only" />
                    {d}
                  </label>
                ))}
                <input name="horaInicio" type="number" min={0} max={23} defaultValue={cfg.followup.horaInicio} className="campo num w-20" aria-label="Das (hora)" />
                <span className="text-[13px] text-tinta-3">às</span>
                <input name="horaFim" type="number" min={1} max={24} defaultValue={cfg.followup.horaFim} className="campo num w-20" aria-label="Até (hora)" />
              </div>
            </fieldset>
            <Enviar className="btn btn-acao self-start">Salvar</Enviar>
          </Form>
        </section>

        <div className="flex flex-col gap-6">
          <section className="caixa flex items-start gap-3 p-5">
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px]">Retomadas</h2>
              <p className="mt-1 text-[13px] text-tinta-3">Quem chamou e sumiu recebe até 3 retomadas (1, 3 e 7 dias), escritas pela IA a partir da conversa. Para quando a pessoa encerra.</p>
            </div>
            <Interruptor ligado={cfg.followup.ligado} acao={ligarFollowup.bind(null, !cfg.followup.ligado)} rotulo="Retomadas" />
          </section>
          <section className="caixa flex items-start gap-3 p-5">
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px]">Prospecção ativa</h2>
              <p className="mt-1 text-[13px] text-tinta-3">
                Manda a primeira mensagem para os cards em &quot;Prévia pronta&quot;, um de cada vez, no ritmo das <Link className="link" href="/travas">Travas</Link> (horário, limite por dia, intervalo). Quando a pessoa responde, o bot assume com a ficha e o link da prévia.
              </p>
            </div>
            <Interruptor ligado={cfg.prospeccao.ligada} acao={ligarProspeccao.bind(null, !cfg.prospeccao.ligada)} rotulo="Prospecção ativa" />
          </section>
          <section className="caixa p-5">
            <h2 className="mb-1 text-[17px]">Comandos pelo celular</h2>
            <ul className="list-disc pl-5 text-[13px] text-tinta-3">
              <li>Você respondeu no meio da conversa: o bot sai por {cfg.pausaHoras}h.</li>
              <li>Mande <b>#bot</b> na conversa do cliente para devolver a conversa ao bot.</li>
              <li>Sua primeira mensagem para alguém novo (abordagem) não pausa o bot: quando a pessoa responder, ele segue.</li>
            </ul>
          </section>
        </div>
      </div>

      <h2 className="mb-3 text-[17px]">Conversas do bot</h2>
      <div className="caixa mb-10 overflow-x-auto">
        <table className="w-full text-[14px]">
          <thead className="text-left text-[12px] text-tinta-3">
            <tr>
              <th className="p-3">Contato</th>
              <th className="p-3">Etapa</th>
              <th className="p-3">Bot</th>
              <th className="p-3">Roteiro</th>
              <th className="p-3">Última do bot</th>
              <th className="p-3">Aviso</th>
            </tr>
          </thead>
          <tbody>
            {conversas.length === 0 && (
              <tr>
                <td colSpan={6} className="p-4 text-tinta-3">
                  Nenhuma conversa ainda.
                </td>
              </tr>
            )}
            {conversas.map((c) => {
              const pausada = c.pausadaAte && c.pausadaAte > agora;
              return (
                <tr key={c.id} className="border-t border-linha align-top">
                  <td className="p-3">
                    <Link className="link font-semibold" href={`/negocios/${c.negocio.id}`}>
                      {c.negocio.nome}
                    </Link>
                    <span className="block text-[12px] text-tinta-3">{numeroLegivel(c.negocio.whatsapp)}</span>
                  </td>
                  <td className="p-3">{NOME_ETAPA[c.negocio.etapa as Etapa] ?? c.negocio.etapa}</td>
                  <td className="p-3">
                    {pausada ? `Calado até ${quando(c.pausadaAte)}` : (STATUS[c.status] ?? c.status)}
                    {pausada && c.pausaMotivo && <span className="block text-[12px] text-tinta-3">{c.pausaMotivo}</span>}
                    {c.responderEm && <span className="block text-[12px] text-acao">respondendo…</span>}
                  </td>
                  <td className="p-3">{c.roteiro ?? "—"}{c.tipo === "prospeccao" ? " · prospecção" : ""}</td>
                  <td className="p-3">{quando(c.ultimaBotEm)}{c.followups ? ` · ${c.followups} retomada(s)` : ""}</td>
                  <td className="max-w-[320px] p-3 text-[12px] text-tinta-3">{c.aviso ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 className="mb-3 text-[17px]">Roteiros</h2>
      <p className="mb-4 max-w-[72ch] text-[14px] text-tinta-3">
        O que o bot sabe e como conversa. A conversa começa no roteiro de sites ou no de encarte (mercados) pelo assunto, e o bot troca sozinho se perceber que é o outro. A Lista negra do painel vale para os dois.
      </p>
      <div className="mb-10 grid gap-6 xl:grid-cols-2">
        {(
          [
            ["sites", "Sites e marca", sites],
            ["encarte", "Encarte (mercados)", encarte],
          ] as const
        ).map(([id, nome, valor]) => (
          <section key={id} className="caixa p-5">
            <h3 className="mb-3 text-[16px]">{nome}</h3>
            <Form acao={salvarRoteiro.bind(null, id)} className="flex flex-col gap-3">
              <textarea name="texto" rows={22} className="campo font-mono text-[12px] leading-relaxed" defaultValue={valor} />
              <Enviar className="btn btn-linha btn-sm self-start">Salvar roteiro</Enviar>
            </Form>
          </section>
        ))}
      </div>
    </>
  );
}
