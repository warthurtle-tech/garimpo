"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";

import { cancelarSites, criarChaveDoMontador, mudarMontagem } from "@/acoes/sites";
import { Caixa, Campo, Lista, Secao, Situacao } from "@/components/blocos";
import { CampoCopiar, Confirmar, DoisTextos, Esperando, SEM_RESPOSTA } from "@/components/cliente";
import { Cod } from "@/components/codigo";
import { Alternativas, Escolha } from "@/components/escolhas";
import { Expansivel } from "@/components/gaveta";
import { Interruptor } from "@/components/interruptor";
import { LogoMarca } from "@/components/marcas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import { emUso, horaVolta, IAS_SITE, parada, RACIOCINIOS, type ConfigSites, type EstadoIa, type IdIa, type Montador, type Raciocinio } from "@/lib/sites/assinaturas";

const RESERVAS = [0, 10, 20, 30, 50].map((r) => ({ valor: String(r), rotulo: r ? `${r}% do limite` : "Nada" }));

type Resposta = { ok: boolean; mensagem?: string };
type Mudanca = Partial<ConfigSites>;

/** "33% do limite de 5 horas e 9% do limite da semana". Limite cuja hora de voltar já passou não conta mais. */
const usoDe = (e: EstadoIa) => {
  const valendo = e.limites.filter((l) => !(l.volta && new Date(l.volta) < new Date()));
  return valendo.length ? `Usou ${valendo.map((l) => `${Math.round(l.usado)}% do limite ${l.nome}`).join(" e ")}.` : e.limites.length ? "Limite renovado." : null;
};

/** Conexões, IA: quem monta os sites, como dividir e como está cada assinatura. */
export function QuemMonta({ cfg: salvo, montador, naFila, endereco }: { cfg: ConfigSites; montador: Montador; naFila: number; endereco: string }) {
  const router = useRouter();
  const [, iniciar] = useTransition();
  // A escolha aparece marcada no clique; se o servidor recusar, volta sozinha.
  const [cfg, prever] = useOptimistic(salvo, (c: ConfigSites, m: Mudanca) => ({ ...c, ...m, modelos: { ...c.modelos, ...m.modelos }, raciocinio: { ...c.raciocinio, ...m.raciocinio } }));

  const pedir = async (m: Mudanca) => {
    const r = await mudarMontagem(m).catch((): Resposta => ({ ok: false, mensagem: SEM_RESPOSTA }));
    if (!r.ok) toast.add({ title: r.mensagem ?? "Não deu certo. Tente de novo.", type: "error" });
    router.refresh();
  };
  const mudar = (m: Mudanca) =>
    iniciar(async () => {
      prever(m);
      await pedir(m);
    });
  const trocarOrdem = (i: number, para: number) => {
    const ordem = [...cfg.ordem];
    [ordem[i], ordem[para]] = [ordem[para], ordem[i]];
    mudar({ ordem });
  };

  const assinaturas = cfg.por === "assinaturas";
  const bem = montador.ligado && !montador.aviso;
  return (
    <div className="flex flex-col gap-8">
      <Secao nivel={3} titulo="Sites dos leads" sub="Quem trabalha quando você pede um site na ficha do negócio.">
        <Caixa>
          <Alternativas<ConfigSites["por"]>
            aria-label="Quem monta os sites"
            valor={cfg.por}
            aoMudar={(por) => mudar({ por })}
            opcoes={[
              { valor: "assinaturas", rotulo: "Minhas assinaturas", dica: "Claude, Gemini e ChatGPT, pelo T3 Code do seu computador. Sem custo por site." },
              { valor: "api", rotulo: "A IA das conversas", dica: "Cobra por site, e o computador pode ficar desligado." },
            ]}
          />
        </Caixa>
      </Secao>

      {assinaturas && (
        <>
          <Secao nivel={3} titulo="Assinaturas">
            <Lista>
              <Situacao tom={bem ? "ok" : "alerta"}>
                {montador.ligado
                  ? (montador.aviso ?? `Montador aberto${montador.computador ? ` em ${montador.computador}` : ""}.`)
                  : montador.visto
                    ? "Montador fechado. Os pedidos esperam na fila até você abrir."
                    : "Falta abrir o montador no seu computador. O passo a passo está no fim desta tela."}
              </Situacao>
              {naFila > 0 && (
                <Situacao
                  tom="neutro"
                  acao={
                    <Confirmar
                      acao={() => cancelarSites()}
                      titulo="Esvaziar a fila de sites?"
                      aviso={naFila === 1 ? "O site que está esperando não será feito. Dá para pedir de novo na ficha do negócio." : `Os ${naFila} sites que estão esperando não serão feitos. Dá para pedir de novo na ficha de cada negócio.`}
                      sim="Esvaziar a fila"
                      variant="outline"
                    >
                      Esvaziar a fila
                    </Confirmar>
                  }
                >
                  {naFila === 1 ? "1 site esperando na fila." : `${naFila} sites esperando na fila.`}
                </Situacao>
              )}
              {cfg.ordem.map((id, i) => {
                const ia = IAS_SITE.find((x) => x.id === id)!;
                const e = montador.ias.find((x) => x.id === id);
                const ligada = cfg.ligadas.includes(id);
                const porque = ligada && montador.visto ? parada(e, cfg.reserva) : null;
                return (
                  <Expansivel
                    key={id}
                    dentro
                    marca={<LogoMarca id={ia.marca} />}
                    titulo={cfg.divisao === "ordem" ? `${i + 1}. ${ia.nome}` : ia.nome}
                    selo={ligada && montador.visto && <Badge variant={porque ? "warning" : "success"}>{porque ? "Parada" : "Pronta"}</Badge>}
                    resumo={porque ?? ((e && usoDe(e)) || (ligada ? "Aparece aqui quando o montador abrir." : "Não monta sites."))}
                    acao="Ajustar"
                    controle={<Interruptor ligado={ligada} rotulo={`Usar ${ia.nome} para sites`} acao={(ligar) => pedir({ ligadas: ligar ? ([...cfg.ligadas, id] as IdIa[]) : cfg.ligadas.filter((x) => x !== id) })} />}
                  >
                    <DetalheIa cfg={cfg} e={e} id={id} nome={ia.nome} mudar={mudar} subir={i > 0 ? () => trocarOrdem(i, i - 1) : undefined} descer={i < cfg.ordem.length - 1 ? () => trocarOrdem(i, i + 1) : undefined} />
                  </Expansivel>
                );
              })}
            </Lista>
          </Secao>

          <Secao nivel={3} titulo="Como dividir">
            <Caixa>
              <FieldGroup>
                <Alternativas<ConfigSites["divisao"]>
                  aria-label="Como dividir os sites entre as IAs"
                  valor={cfg.divisao}
                  aoMudar={(divisao) => mudar({ divisao })}
                  opcoes={[
                    { valor: "revezar", rotulo: "Revezar", dica: "Um site para cada IA, todas trabalhando ao mesmo tempo." },
                    { valor: "ordem", rotulo: "Por ordem", dica: "Usa a primeira até chegar no limite, depois passa para a próxima." },
                  ]}
                />
                <Separator />
                <Field orientation="responsive">
                  <FieldContent>
                    <FieldLabel htmlFor="reserva">Guardar para o meu uso</FieldLabel>
                    <FieldDescription id="reserva-apoio">Quem chegar nesse ponto para de montar sites até o limite voltar.</FieldDescription>
                  </FieldContent>
                  <Escolha id="reserva" aria-describedby="reserva-apoio" valor={String(cfg.reserva)} aoMudar={(r) => mudar({ reserva: Number(r) })} opcoes={RESERVAS} className="w-40 shrink-0" />
                </Field>
              </FieldGroup>
            </Caixa>
          </Secao>

          <ComoLigar visto={!!montador.visto} endereco={endereco} />
        </>
      )}
    </div>
  );
}

function DetalheIa({ cfg, e, id, nome, mudar, subir, descer }: { cfg: ConfigSites; e?: EstadoIa; id: IdIa; nome: string; mudar: (m: Mudanca) => void; subir?: () => void; descer?: () => void }) {
  const uso = e && emUso(cfg, e);
  const voltas = e?.limites.filter((l) => l.volta && new Date(l.volta) > new Date()) ?? [];
  return (
    <div className="flex flex-col gap-4">
      {!e?.modelos.length && <p className="text-foreground/80">Os modelos aparecem quando o montador está aberto e o {nome} conectado no T3 Code.</p>}
      {!!e?.modelos.length && (
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          <Campo rotulo="Modelo">
            <Escolha valor={uso?.modelo} aoMudar={(m) => mudar({ modelos: { [id]: m } })} opcoes={e.modelos.map((m) => ({ valor: m.id, rotulo: m.nome }))} />
          </Campo>
          {!!uso?.raciocinio && (
            <Campo rotulo="Raciocínio" dica="Mais raciocínio: pensa mais, demora mais e gasta mais do limite.">
              <Escolha<Raciocinio>
                valor={uso.raciocinio}
                aoMudar={(r) => mudar({ raciocinio: { [id]: r } })}
                opcoes={RACIOCINIOS.filter((r) => uso.niveis.includes(r.id)).map((r) => ({ valor: r.id, rotulo: r.nome[0].toUpperCase() + r.nome.slice(1) }))}
              />
            </Campo>
          )}
        </div>
      )}
      {(e?.plano || voltas.length > 0) && (
        <ul className="text-muted-foreground">
          {e?.plano && <li>Assinatura: {e.plano}.</li>}
          {voltas.map((l) => (
            <li key={l.nome}>
              O limite {l.nome} zera em {horaVolta(l.volta)}.
            </li>
          ))}
        </ul>
      )}
      {cfg.divisao === "ordem" && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={!subir} onClick={subir}>
            Subir na ordem
          </Button>
          <Button variant="outline" size="sm" disabled={!descer} onClick={descer}>
            Descer na ordem
          </Button>
        </div>
      )}
    </div>
  );
}

const Nome = ({ children }: { children: ReactNode }) => <strong className="font-medium text-foreground">{children}</strong>;

function ComoLigar({ visto, endereco }: { visto: boolean; endereco: string }) {
  const [chave, setChave] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, iniciar] = useTransition();
  const criar = async (): Promise<Resposta> => {
    const r = await criarChaveDoMontador().catch((): Awaited<ReturnType<typeof criarChaveDoMontador>> => ({ ok: false, mensagem: SEM_RESPOSTA }));
    if (r.chave) setChave(r.chave);
    return { ok: r.ok, mensagem: r.mensagem };
  };
  return (
    <Expansivel titulo="Como ligar o montador" resumo="O programa do seu computador que passa os pedidos para o T3 Code." acao="Ver" aberto={!visto}>
      <ol className="flex max-w-140 list-decimal flex-col gap-3 pl-5 text-foreground/80 marker:text-muted-foreground">
        <li>Deixe o T3 Code aberto no computador, com Claude, Codex (é o ChatGPT) e Antigravity (é o Gemini) conectados.</li>
        <li>
          Na pasta do Garimpo, abra <Nome>servicos</Nome>, depois <Nome>montador</Nome>, e dê dois cliques em <Nome>Abrir montador</Nome>.
        </li>
        <li>
          Na primeira vez, ele pede o endereço e a chave. Com o Garimpo neste mesmo computador, é só apertar Enter no endereço. Em outro, use <Cod>{endereco}</Cod>. A chave você cria aqui:
          <div className="mt-3 flex flex-col items-start gap-2">
            {chave ? (
              <CampoCopiar rotulo="Chave do montador" dica="Cole na janela do montador. Ela não aparece de novo." texto={chave} />
            ) : visto ? (
              <Confirmar acao={criar} titulo="Criar outra chave do montador?" aviso="A chave atual para de valer, e o montador aberto vai pedir a nova." sim="Criar chave" perigo={false}>
                Criar chave nova
              </Confirmar>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={criando}
                onClick={() =>
                  iniciar(async () => {
                    const r = await criar();
                    setErro(r.ok ? null : (r.mensagem ?? "Não deu para criar a chave. Tente de novo."));
                  })
                }
              >
                <DoisTextos um="Criar chave do montador" outro={<Esperando />} trocado={criando} />
              </Button>
            )}
            {erro && <FieldError>{erro}</FieldError>}
          </div>
        </li>
        <li>Deixe a janela do montador aberta enquanto quiser sites sendo feitos. Com ela fechada, os pedidos esperam na fila.</li>
      </ol>
    </Expansivel>
  );
}
