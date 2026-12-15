"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { cancelarSites, criarChaveDoMontador, mudarMontagem } from "@/acoes/sites";
import { Confirmar, Copiar } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { Interruptor } from "@/components/interruptor";
import { LogoMarca } from "@/components/marcas";
import { Campo } from "@/components/ui";
import { emUso, horaVolta, IAS_SITE, parada, RACIOCINIOS, type ConfigSites, type EstadoIa, type IdIa, type Montador, type Raciocinio } from "@/lib/sites/assinaturas";

const RESERVAS = [0, 10, 20, 30, 50];

type Resposta = { ok: boolean; mensagem?: string };

function Opcao({ nome, marcada, titulo, texto, aoEscolher, desligado }: { nome: string; marcada: boolean; titulo: string; texto: string; aoEscolher: () => void; desligado: boolean }) {
  return (
    <label className="linha-clicavel flex cursor-pointer items-start gap-3 px-4 py-3 text-[15px] sm:px-5">
      <input type="radio" name={nome} checked={marcada} disabled={desligado} onChange={aoEscolher} className="caixinha mt-0.5" />
      <span className="min-w-0">
        <span className="block font-medium">{titulo}</span>
        <span className="block text-[13px] text-tinta-3">{texto}</span>
      </span>
    </label>
  );
}

const Titulo = ({ children, sub, id }: { children: ReactNode; sub?: ReactNode; id?: string }) => (
  <div className="mb-2.5 mt-8">
    <h3 id={id} className="text-[15px]">
      {children}
    </h3>
    {sub && <p className="text-[13px] text-tinta-3">{sub}</p>}
  </div>
);

/** "33% do limite de 5 horas e 9% do limite da semana". Limite cuja hora de voltar já passou não conta mais. */
const usoDe = (e: EstadoIa) => {
  const valendo = e.limites.filter((l) => !(l.volta && new Date(l.volta) < new Date()));
  return valendo.length ? `Usou ${valendo.map((l) => `${Math.round(l.usado)}% do limite ${l.nome}`).join(" e ")}` : e.limites.length ? "Limite renovado" : null;
};

/** Conexões, IA: quem monta os sites, como dividir e como está cada assinatura. */
export function QuemMonta({ cfg, montador, naFila, endereco }: { cfg: ConfigSites; montador: Montador; naFila: number; endereco: string }) {
  const router = useRouter();
  const [mexendo, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const pedir = async (fn: () => Promise<Resposta>) => {
    const r = await fn().catch((): Resposta => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." }));
    setErro(r.ok ? null : (r.mensagem ?? "Não deu certo. Tente de novo."));
    router.refresh();
  };
  const mudar = (m: Partial<ConfigSites>) => iniciar(() => pedir(() => mudarMontagem(m)));
  const trocarOrdem = (i: number, para: number) => {
    const ordem = [...cfg.ordem];
    [ordem[i], ordem[para]] = [ordem[para], ordem[i]];
    mudar({ ordem });
  };

  const assinaturas = cfg.por === "assinaturas";
  return (
    <>
      <Titulo id="quem-monta" sub="Quem trabalha quando você pede um site na ficha do negócio.">
        Sites dos leads
      </Titulo>
      <div className="caixa lista" role="radiogroup" aria-labelledby="quem-monta">
        <Opcao nome="por" marcada={assinaturas} desligado={mexendo} aoEscolher={() => mudar({ por: "assinaturas" })} titulo="Minhas assinaturas" texto="Claude, Gemini e ChatGPT, pelo T3 Code do seu computador. Sem custo por site." />
        <Opcao nome="por" marcada={!assinaturas} desligado={mexendo} aoEscolher={() => mudar({ por: "api" })} titulo="A IA das conversas" texto="Cobra por site, e o computador pode ficar desligado." />
      </div>
      {erro && (
        <p role="alert" className="mt-2.5 text-[14px] text-erro">
          {erro}
        </p>
      )}

      {assinaturas && (
        <>
          <Titulo>Assinaturas</Titulo>
          <div className="caixa lista">
            <div className="flex items-center gap-3 px-4 py-3 text-[14px] text-tinta-2 sm:px-5">
              <span className={`ponto ${montador.ligado && !montador.aviso ? "bg-ok" : "bg-alerta"}`} aria-hidden />
              <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {montador.ligado
                  ? (montador.aviso ?? `Montador aberto${montador.computador ? ` em ${montador.computador}` : ""}.`)
                  : montador.visto
                    ? "Montador fechado. Os pedidos esperam na fila até você abrir."
                    : "Falta abrir o montador no seu computador. O passo a passo está no fim desta tela."}
              </p>
            </div>
            {cfg.ordem.map((id, i) => {
              const ia = IAS_SITE.find((x) => x.id === id)!;
              const e = montador.ias.find((x) => x.id === id);
              const ligada = cfg.ligadas.includes(id);
              const porque = ligada && montador.visto ? parada(e, cfg.reserva) : null;
              return (
                <Expansivel
                  key={id}
                  dentro
                  marca={<LogoMarca id={ia.marca} tamanho={28} />}
                  titulo={cfg.divisao === "ordem" ? `${i + 1}. ${ia.nome}` : ia.nome}
                  selo={ligada && montador.visto ? <span className={`selo ${porque ? "selo-alerta" : "selo-ok"}`}>{porque ? "Parada" : "Pronta"}</span> : null}
                  resumo={porque ?? ((e && usoDe(e)) || (ligada ? "Aparece aqui quando o montador abrir." : "Não monta sites."))}
                  acao="Ajustar"
                  controle={<Interruptor ligado={ligada} rotulo={`Usar ${ia.nome} para sites`} acao={(ligar) => pedir(() => mudarMontagem({ ligadas: ligar ? ([...cfg.ligadas, id] as IdIa[]) : cfg.ligadas.filter((x) => x !== id) }))} />}
                >
                  <DetalheIa cfg={cfg} e={e} id={id} nome={ia.nome} mexendo={mexendo} mudar={mudar} subir={i > 0 ? () => trocarOrdem(i, i - 1) : undefined} descer={i < cfg.ordem.length - 1 ? () => trocarOrdem(i, i + 1) : undefined} />
                </Expansivel>
              );
            })}
          </div>

          <Titulo id="dividir">Como dividir</Titulo>
          <div className="caixa lista" role="radiogroup" aria-labelledby="dividir">
            <Opcao nome="divisao" marcada={cfg.divisao === "revezar"} desligado={mexendo} aoEscolher={() => mudar({ divisao: "revezar" })} titulo="Revezar" texto="Um site para cada IA, todas trabalhando ao mesmo tempo." />
            <Opcao nome="divisao" marcada={cfg.divisao === "ordem"} desligado={mexendo} aoEscolher={() => mudar({ divisao: "ordem" })} titulo="Por ordem" texto="Usa a primeira até chegar no limite, depois passa para a próxima." />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
              <label htmlFor="reserva" className="min-w-0 flex-1 basis-[240px]">
                <span className="block text-[15px] font-medium">Guardar para o meu uso</span>
                <span className="block text-[13px] text-tinta-3">Quem chegar nesse ponto para de montar sites até o limite voltar.</span>
              </label>
              <select id="reserva" className="campo campo-sm w-auto" value={cfg.reserva} disabled={mexendo} onChange={(ev) => mudar({ reserva: Number(ev.target.value) })}>
                {RESERVAS.map((r) => (
                  <option key={r} value={r}>
                    {r ? `${r}% do limite` : "Nada"}
                  </option>
                ))}
              </select>
            </div>
            {naFila > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                <p className="text-[15px]">{naFila === 1 ? "1 site esperando na fila" : `${naFila} sites esperando na fila`}</p>
                <form action={() => pedir(() => cancelarSites())}>
                  <Confirmar titulo="Esvaziar a fila de sites?" aviso={naFila === 1 ? "O site que está esperando não será feito. Dá para pedir de novo na ficha do negócio." : `Os ${naFila} sites que estão esperando não serão feitos. Dá para pedir de novo na ficha de cada negócio.`} sim="Esvaziar a fila" className="btn btn-linha btn-sm">
                    Esvaziar a fila
                  </Confirmar>
                </form>
              </div>
            )}
          </div>

          <div className="mt-4">
            <ComoLigar visto={!!montador.visto} endereco={endereco} />
          </div>
        </>
      )}
    </>
  );
}

function DetalheIa({ cfg, e, id, nome, mexendo, mudar, subir, descer }: { cfg: ConfigSites; e?: EstadoIa; id: IdIa; nome: string; mexendo: boolean; mudar: (m: Partial<ConfigSites>) => void; subir?: () => void; descer?: () => void }) {
  const uso = e && emUso(cfg, e);
  const voltas = e?.limites.filter((l) => l.volta && new Date(l.volta) > new Date()) ?? [];
  return (
    <div className="flex flex-col gap-4">
      {!e?.modelos.length && <p className="text-[14px] text-tinta-2">Os modelos aparecem quando o montador está aberto e o {nome} conectado no T3 Code.</p>}
      {!!e?.modelos.length && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Modelo">
            <select className="campo" disabled={mexendo} value={uso?.modelo} onChange={(ev) => mudar({ modelos: { [id]: ev.target.value } })}>
              {e.modelos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </Campo>
          {!!uso?.raciocinio && (
            <Campo rotulo="Raciocínio" dica="Mais raciocínio: pensa mais, demora mais e gasta mais do limite.">
              <select className="campo" disabled={mexendo} value={uso.raciocinio} onChange={(ev) => mudar({ raciocinio: { [id]: ev.target.value as Raciocinio } })}>
                {RACIOCINIOS.filter((r) => uso.niveis.includes(r.id)).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome[0].toUpperCase() + r.nome.slice(1)}
                  </option>
                ))}
              </select>
            </Campo>
          )}
        </div>
      )}
      {(e?.plano || voltas.length > 0) && (
        <ul className="text-[13px] text-tinta-3">
          {e?.plano && <li>Assinatura: {e.plano}.</li>}
          {voltas.map((l) => (
            <li key={l.nome}>
              O limite {l.nome} zera em {horaVolta(l.volta)}.
            </li>
          ))}
        </ul>
      )}
      {cfg.divisao === "ordem" && (
        <div className="flex gap-2">
          <button type="button" className="btn btn-linha btn-sm" disabled={!subir || mexendo} onClick={subir}>
            Subir na ordem
          </button>
          <button type="button" className="btn btn-linha btn-sm" disabled={!descer || mexendo} onClick={descer}>
            Descer na ordem
          </button>
        </div>
      )}
    </div>
  );
}

function ComoLigar({ visto, endereco }: { visto: boolean; endereco: string }) {
  const [chave, setChave] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, iniciar] = useTransition();
  const criar = () =>
    iniciar(async () => {
      const r = await criarChaveDoMontador().catch((): Awaited<ReturnType<typeof criarChaveDoMontador>> => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." }));
      setChave(r.chave ?? null);
      setErro(r.ok ? null : (r.mensagem ?? "Não deu para criar a chave. Tente de novo."));
    });
  const B = ({ children }: { children: ReactNode }) => <strong className="font-medium text-tinta">{children}</strong>;
  return (
    <Expansivel titulo="Como ligar o montador" resumo="O programa do seu computador que passa os pedidos para o T3 Code" acao="Ver" aberto={!visto}>
      <ol className="flex max-w-[64ch] list-decimal flex-col gap-3 pl-5 text-[14px] text-tinta-2 marker:text-tinta-3">
        <li>Deixe o T3 Code aberto no computador, com Claude, Codex (é o ChatGPT) e Antigravity (é o Gemini) conectados.</li>
        <li>
          Na pasta do Garimpo, abra <B>servicos</B>, depois <B>montador</B>, e dê dois cliques em <B>Abrir montador</B>.
        </li>
        <li>
          Na primeira vez, ele pede o endereço e a chave. Com o Garimpo neste mesmo computador, é só apertar Enter no endereço. Em outro, use <span className="cod">{endereco}</span>. A chave você cria aqui:
          <div className="mt-2.5 flex flex-col items-start gap-2">
            {chave ? (
              <>
                <div className="flex max-w-full items-center gap-2">
                  <code className="codigo min-w-0 truncate px-3 py-2">{chave}</code>
                  <Copiar texto={chave} />
                </div>
                <p className="text-[13px] text-tinta-3">Cole na janela do montador. Ela não aparece de novo.</p>
              </>
            ) : visto ? (
              <form action={criar}>
                <Confirmar titulo="Criar outra chave do montador?" aviso="A chave atual para de valer, e o montador aberto vai pedir a nova." sim="Criar chave" perigo={false} className="btn btn-linha btn-sm">
                  Criar chave nova
                </Confirmar>
              </form>
            ) : (
              <button type="button" className="btn btn-linha btn-sm" disabled={criando} onClick={criar}>
                Criar chave do montador
              </button>
            )}
            {erro && (
              <p role="alert" className="text-[13px] text-erro">
                {erro}
              </p>
            )}
          </div>
        </li>
        <li>Deixe a janela do montador aberta enquanto quiser sites sendo feitos. Com ela fechada, os pedidos esperam na fila.</li>
      </ol>
    </Expansivel>
  );
}
