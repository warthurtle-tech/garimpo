"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { cancelarSites, criarChaveDoMontador, mudarMontagem } from "@/acoes/sites";
import { Copiar } from "@/components/cliente";
import { Interruptor } from "@/components/interruptor";
import { LogoMarca } from "@/components/marcas";
import { emUso, horaVolta, IAS_SITE, parada, RACIOCINIOS, type ConfigSites, type IdIa, type Montador, type Raciocinio } from "@/lib/sites/assinaturas";

const RESERVAS = [0, 10, 20, 30, 50];

function Opcao({ nome, marcada, titulo, texto, aoEscolher, desligado }: { nome: string; marcada: boolean; titulo: string; texto: string; aoEscolher: () => void; desligado: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-linha px-4 py-3 has-[:checked]:border-acao has-[:checked]:bg-acao-suave">
      <input type="radio" name={nome} checked={marcada} disabled={desligado} onChange={aoEscolher} className="mt-1 accent-[var(--acao)]" />
      <span>
        <span className="block text-[14px] font-semibold">{titulo}</span>
        <span className="block text-[13px] text-tinta-3">{texto}</span>
      </span>
    </label>
  );
}

/** Conexões → IA: quem monta os sites, como dividir e como está cada assinatura. */
export function QuemMonta({ cfg, montador, naFila, endereco }: { cfg: ConfigSites; montador: Montador; naFila: number; endereco: string }) {
  const router = useRouter();
  const [mexendo, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [chave, setChave] = useState<string | null>(null);

  const rodar = (fn: () => Promise<{ ok: boolean; mensagem?: string }>) =>
    iniciar(async () => {
      const r = await fn().catch(() => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." }));
      setErro(r.ok ? null : (r.mensagem ?? "Não deu certo. Tente de novo."));
      router.refresh();
    });
  const mudar = (m: Partial<ConfigSites>) => rodar(() => mudarMontagem(m));
  const trocarOrdem = (i: number, para: number) => {
    const ordem = [...cfg.ordem];
    [ordem[i], ordem[para]] = [ordem[para], ordem[i]];
    mudar({ ordem });
  };
  const criarChave = () =>
    rodar(async () => {
      const r = await criarChaveDoMontador();
      if (r.chave) setChave(r.chave);
      return r;
    });

  const assinaturas = cfg.por === "assinaturas";
  return (
    <section className="caixa mb-6 p-5 sm:p-6" aria-labelledby="quem-monta">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="quem-monta" className="text-[20px]">
          Quem monta os sites
        </h2>
        {assinaturas && (montador.ligado ? <span className="selo selo-ok">montador aberto{montador.computador ? ` em ${montador.computador}` : ""}</span> : <span className="selo selo-alerta">{montador.visto ? "montador fechado" : "falta ligar o montador"}</span>)}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Opcao nome="por" marcada={assinaturas} desligado={mexendo} aoEscolher={() => mudar({ por: "assinaturas" })} titulo="Minhas assinaturas" texto="Claude, Gemini e ChatGPT, pelo T3 Code do seu computador. Sem custo por site." />
        <Opcao nome="por" marcada={!assinaturas} desligado={mexendo} aoEscolher={() => mudar({ por: "api" })} titulo="IA com chave" texto="A IA ligada aqui embaixo. Cobra por site, e o computador pode ficar desligado." />
      </div>
      {erro && (
        <p role="alert" className="mt-3 text-[14px] text-erro">
          {erro}
        </p>
      )}

      {assinaturas && (
        <>
          {montador.aviso && montador.ligado && <p className="mt-4 rounded-xl border border-linha bg-rebaixo px-4 py-3 text-[14px] text-alerta">{montador.aviso}</p>}

          <ul className="mt-5 flex flex-col divide-y divide-linha rounded-xl border border-linha">
            {cfg.ordem.map((id, i) => {
              const ia = IAS_SITE.find((x) => x.id === id)!;
              const e = montador.ias.find((x) => x.id === id);
              const ligada = cfg.ligadas.includes(id);
              const uso = e && emUso(cfg, e);
              const porque = montador.visto ? parada(e, cfg.reserva) : null;
              return (
                <li key={id} className={`flex flex-wrap items-start gap-x-4 gap-y-3 p-4 ${ligada ? "" : "opacity-60"}`}>
                  <LogoMarca id={ia.marca} tamanho={36} />
                  <div className="min-w-[180px] flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                      {ia.nome}
                      {ligada && montador.visto && <span className={`selo ${porque ? "selo-alerta" : "selo-ok"}`}>{porque ? "parada" : "pronta"}</span>}
                    </p>
                    {e?.plano && <p className="text-[13px] text-tinta-3">{e.plano}</p>}
                    {ligada && porque && <p className="mt-1 text-[13px] text-tinta-2">{porque}</p>}
                    {!!e?.limites.length && (
                      <dl className="mt-2 grid max-w-[420px] gap-1.5">
                        {e.limites.map((l) => (
                          <div key={l.nome} className="grid grid-cols-[64px_1fr_80px] items-center gap-2 text-[12px] text-tinta-3" title={l.volta ? `Volta em ${horaVolta(l.volta)}` : undefined}>
                            <dt>{l.nome.replace(/^d[aeo] /, "")}</dt>
                            <dd className="h-1.5 overflow-hidden rounded-full bg-rebaixo" aria-hidden>
                              <span className={`block h-full rounded-full ${l.usado >= 100 - cfg.reserva ? "bg-alerta" : "bg-acao"}`} style={{ width: `${Math.min(100, l.usado)}%` }} />
                            </dd>
                            <dd className="num text-right">{Math.round(l.usado)}% usado</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {cfg.divisao === "ordem" && (
                      <span className="flex">
                        <button type="button" className="btn btn-fantasma btn-sm" aria-label={`Subir ${ia.nome}`} disabled={i === 0 || mexendo} onClick={() => trocarOrdem(i, i - 1)}>
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button type="button" className="btn btn-fantasma btn-sm" aria-label={`Descer ${ia.nome}`} disabled={i === cfg.ordem.length - 1 || mexendo} onClick={() => trocarOrdem(i, i + 1)}>
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </span>
                    )}
                    {!!e?.modelos.length && (
                      <select aria-label={`Modelo do ${ia.nome}`} className="campo h-[34px] w-auto max-w-[190px] py-0 pr-8 text-[13px]" disabled={mexendo} value={uso?.modelo} onChange={(ev) => mudar({ modelos: { [id]: ev.target.value } })}>
                        {e.modelos.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nome}
                          </option>
                        ))}
                      </select>
                    )}
                    {!!uso?.raciocinio && (
                      <select aria-label={`Raciocínio do ${ia.nome}`} className="campo h-[34px] w-auto py-0 pr-8 text-[13px]" disabled={mexendo} value={uso.raciocinio} onChange={(ev) => mudar({ raciocinio: { [id]: ev.target.value as Raciocinio } })}>
                        {RACIOCINIOS.filter((r) => uso.niveis.includes(r.id)).map((r) => (
                          <option key={r.id} value={r.id}>
                            Raciocínio {r.nome}
                          </option>
                        ))}
                      </select>
                    )}
                    <Interruptor ligado={ligada} rotulo={`Usar ${ia.nome} para sites`} acao={async () => mudar({ ligadas: ligada ? cfg.ligadas.filter((x) => x !== id) : ([...cfg.ligadas, id] as IdIa[]) })} />
                  </div>
                </li>
              );
            })}
          </ul>
          {montador.ias.some((e) => e.modelos.some((m) => m.raciocinio)) && <p className="mt-2 text-[13px] text-tinta-3">Com mais raciocínio, a IA pensa mais antes de escrever: o site demora mais e gasta mais do limite.</p>}

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Opcao nome="divisao" marcada={cfg.divisao === "revezar"} desligado={mexendo} aoEscolher={() => mudar({ divisao: "revezar" })} titulo="Revezar" texto="Um site para cada IA. As três trabalham ao mesmo tempo." />
            <Opcao nome="divisao" marcada={cfg.divisao === "ordem"} desligado={mexendo} aoEscolher={() => mudar({ divisao: "ordem" })} titulo="Por ordem" texto="Usa a primeira da lista até chegar no limite, depois passa para a próxima." />
          </div>
          <label className="mt-4 flex flex-wrap items-center gap-2 text-[14px]">
            Guardar para o meu uso
            <select className="campo h-[34px] w-auto py-0 pr-8 text-[13px]" value={cfg.reserva} disabled={mexendo} onChange={(e) => mudar({ reserva: Number(e.target.value) })}>
              {RESERVAS.map((r) => (
                <option key={r} value={r}>
                  {r ? `${r}% do limite` : "nada, pode usar tudo"}
                </option>
              ))}
            </select>
            <span className="text-[13px] text-tinta-3">A IA que passar disso para de montar sites até o limite voltar.</span>
          </label>

          {naFila > 0 && (
            <p className="mt-5 flex flex-wrap items-center gap-3 border-t border-linha pt-4 text-[14px]">
              {naFila === 1 ? "1 site esperando na fila." : `${naFila} sites esperando na fila.`}
              <button type="button" className="btn btn-linha btn-sm" disabled={mexendo} onClick={() => rodar(() => cancelarSites())}>
                Esvaziar a fila
              </button>
            </p>
          )}

          <details className="mt-5 border-t border-linha pt-4" open={!montador.visto || !!chave}>
            <summary className="cursor-pointer text-[14px] font-semibold">Como ligar o montador</summary>
            <ol className="mt-3 flex list-decimal flex-col gap-3 pl-5 text-[14px] text-tinta-2">
              <li>Deixe o T3 Code aberto no computador, com Claude, Codex (é o ChatGPT) e Antigravity (é o Gemini) conectados nele.</li>
              <li>
                Na pasta do Garimpo, entre em <code className="num">servicos</code>, depois <code className="num">montador</code>, e dê dois cliques em <strong>Abrir montador</strong>.
              </li>
              <li>
                Só na primeira vez ele pede o endereço e a chave. Com o Garimpo neste mesmo computador, ele acha o endereço sozinho: é só apertar Enter. Se não for, use <code className="num">{endereco}</code>. A chave você cria aqui:
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {chave ? (
                    <>
                      <code className="num min-w-0 max-w-full truncate rounded-md bg-rebaixo px-2.5 py-1.5 text-[13px]">{chave}</code>
                      <Copiar texto={chave} />
                      <span className="text-[13px] text-tinta-3">Cole na janela do montador. Ela não aparece de novo.</span>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn btn-linha btn-sm" disabled={mexendo} onClick={criarChave}>
                        Criar chave do montador
                      </button>
                      {montador.visto && <span className="text-[13px] text-tinta-3">A chave atual para de valer.</span>}
                    </>
                  )}
                </div>
              </li>
              <li>Deixe a janela do montador aberta enquanto quiser sites sendo feitos. Com ela fechada, os pedidos esperam na fila.</li>
            </ol>
          </details>
        </>
      )}
    </section>
  );
}
