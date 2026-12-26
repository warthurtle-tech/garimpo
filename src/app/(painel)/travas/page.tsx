import Link from "next/link";
import type { ReactNode } from "react";

import { ajustarTrava, ligarTrava } from "@/acoes/travas";
import { BotaoLink, Cabecalho, Campo, Linha, Lista, Secao } from "@/components/blocos";
import { Enviar, Form } from "@/components/cliente";
import { Dias } from "@/components/dias";
import { Expansivel } from "@/components/gaveta";
import { Interruptor } from "@/components/interruptor";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { configBot } from "@/lib/bot/config";
import { enviosDeHoje } from "@/lib/conversa";
import { gastoDeHojeUsd, lerPrecos } from "@/lib/custos";
import { db } from "@/lib/db";
import { diasPorExtenso } from "@/lib/dias";
import { inicioDoDia } from "@/lib/regras";
import { exigirUsuario } from "@/lib/sessao";
import { numeroLegivel } from "@/lib/telefone";
import { dentroDoHorario, lerTravas, type IdTrava } from "@/lib/travas";

export const metadata = { title: "Travas" };

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const minutos = (seg: number) => (seg / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Uma trava: o nome, como está valendo agora, os valores em "Ajustar" e o interruptor. */
function Trava({ id, ligado, titulo, agora, children }: { id: IdTrava; ligado: boolean; titulo: string; agora: ReactNode; children?: ReactNode }) {
  const botao = <Interruptor ligado={ligado} acao={ligarTrava.bind(null, id)} rotulo={titulo} />;
  if (!children)
    return (
      <Linha titulo={titulo} texto={agora}>
        {botao}
      </Linha>
    );
  return (
    <Expansivel dentro titulo={titulo} resumo={agora} acao="Ajustar" controle={botao}>
      <Form acao={ajustarTrava.bind(null, id)} className="max-w-105">
        {children}
        <Enviar>Salvar</Enviar>
      </Form>
    </Expansivel>
  );
}

function Grupo({ titulo, children, nota }: { titulo: string; children: ReactNode; nota?: ReactNode }) {
  return (
    <Secao titulo={titulo}>
      <Lista>{children}</Lista>
      {nota && <p className="text-muted-foreground">{nota}</p>}
    </Secao>
  );
}

function DeAte({ min, max, nomes, unidade, minimo }: { min: number; max: number; nomes: [string, string]; unidade: string; minimo: number }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <Campo rotulo={`De (${unidade})`}>
        <Input name={nomes[0]} type="number" inputMode="numeric" min={minimo} step="any" required defaultValue={min} className="tabular-nums" />
      </Campo>
      <Campo rotulo={`Até (${unidade})`}>
        <Input name={nomes[1]} type="number" inputMode="numeric" min={minimo} step="any" required defaultValue={max} className="tabular-nums" />
      </Campo>
    </div>
  );
}

export default async function PaginaTravas() {
  await exigirUsuario();
  const [t, hoje, iaHoje, usd, precos, bot] = await Promise.all([
    lerTravas(),
    enviosDeHoje(),
    db.evento.count({ where: { porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
    gastoDeHojeUsd(),
    lerPrecos(),
    configBot(),
  ]);
  const gasto = brl(usd * precos.dolar);
  const liberados = t.modoTeste.numeros.length;

  return (
    <div className="max-w-180">
      <Cabecalho titulo="Travas" sub="O que segura as mensagens que saem sozinhas. O que você escreve no painel só passa pelo modo teste e pela lista negra." />
      <div className="flex flex-col gap-8">
        <Grupo titulo="Valem para tudo">
          <Trava
            id="modoTeste"
            ligado={t.modoTeste.ligado}
            titulo="Modo teste"
            agora={
              !t.modoTeste.ligado
                ? "Desligado: qualquer negócio pode receber mensagem."
                : !liberados
                  ? "Nenhum número liberado: ninguém recebe mensagem."
                  : `Só ${liberados === 1 ? "1 número recebe" : `${liberados} números recebem`} mensagem, até as que você escreve.`
            }
          >
            <Campo rotulo="Números de teste" dica="Um por linha, com DDD.">
              <Textarea name="numeros" inputMode="tel" className="min-h-24 tabular-nums" defaultValue={t.modoTeste.numeros.map(numeroLegivel).join("\n")} />
            </Campo>
          </Trava>
          <Trava
            id="teto"
            ligado={t.teto.ligado}
            titulo="Teto de gasto por dia"
            agora={t.teto.ligado ? `${gasto} de ${brl(t.teto.reaisDia)} hoje. Passou disso, IA, transcrição e voz paga param até amanhã.` : `${gasto} hoje, sem teto.`}
          >
            <Campo
              rotulo="Teto por dia, em reais"
              dica={
                <>
                  O que já foi gasto está em <Link href="/custos">Custos</Link>.
                </>
              }
            >
              <Input name="reaisDia" type="number" inputMode="decimal" step="0.5" min={0.5} required defaultValue={t.teto.reaisDia} className="tabular-nums" />
            </Campo>
          </Trava>
        </Grupo>

        <Grupo
          titulo={bot.ligado ? "Só na primeira mensagem para gente nova" : "Nas mensagens automáticas"}
          nota={
            bot.ligado && (
              <>
                Quem já está conversando continua recebendo resposta. Para o bot parar de responder, desligue em{" "}
                <Link href="/bot" className="link">
                  Bot
                </Link>
                .
              </>
            )
          }
        >
          <Trava
            id="pausa"
            ligado={t.pausa.ligado}
            titulo="Pausar os robôs"
            agora={t.pausa.ligado ? (bot.ligado ? "Pausado: ninguém novo recebe mensagem." : "Pausado: nada sai sozinho. O que a IA escreve espera a sua aprovação.") : "Sem pausa."}
          />
          <Trava id="limiteDia" ligado={t.limiteDia.ligado} titulo="Limite por dia" agora={t.limiteDia.ligado ? `${hoje} de ${t.limiteDia.valor} hoje.` : `${hoje} hoje, sem limite.`}>
            <Campo rotulo="Mensagens por dia">
              <Input name="valor" type="number" inputMode="numeric" min={1} max={1000} required defaultValue={t.limiteDia.valor} className="tabular-nums" />
            </Campo>
          </Trava>
          <Trava
            id="espacamento"
            ligado={t.espacamento.ligado}
            titulo="Intervalo entre uma e outra"
            agora={t.espacamento.ligado ? `De ${minutos(t.espacamento.minSeg)} a ${minutos(t.espacamento.maxSeg)} minutos, para não parecer disparo.` : "Sem intervalo: uma logo depois da outra."}
          >
            <DeAte min={t.espacamento.minSeg / 60} max={t.espacamento.maxSeg / 60} nomes={["minMin", "maxMin"]} unidade="minutos" minimo={0.5} />
          </Trava>
          <Trava
            id="horario"
            ligado={t.horario.ligado}
            titulo="Horário de envio"
            agora={
              t.horario.ligado
                ? `Das ${t.horario.inicio} às ${t.horario.fim}, ${diasPorExtenso(t.horario.dias)}. ${dentroDoHorario(t.horario) ? "Agora pode sair." : "Agora está fora do horário."}`
                : "A qualquer hora."
            }
          >
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="Das">
                <Input name="inicio" type="time" required defaultValue={t.horario.inicio} className="tabular-nums" />
              </Campo>
              <Campo rotulo="Às">
                <Input name="fim" type="time" required defaultValue={t.horario.fim} className="tabular-nums" />
              </Campo>
            </div>
            <Dias marcados={t.horario.dias} domingo={0} />
          </Trava>
        </Grupo>

        {/* Só valem para a resposta automática antiga, que não roda com o bot ligado. */}
        {!bot.ligado && (
          <Grupo titulo="Nas respostas da IA">
            <Trava
              id="iaPorConversa"
              ligado={t.iaPorConversa.ligado}
              titulo="Limite por conversa"
              agora={t.iaPorConversa.ligado ? `Até ${t.iaPorConversa.valor} por dia em cada conversa. Depois, a IA para e avisa você.` : "Sem limite por conversa."}
            >
              <Campo rotulo="Mensagens por conversa, por dia">
                <Input name="valor" type="number" inputMode="numeric" min={1} max={50} required defaultValue={t.iaPorConversa.valor} className="tabular-nums" />
              </Campo>
            </Trava>
            <Trava id="iaPorDia" ligado={t.iaPorDia.ligado} titulo="Limite da IA por dia" agora={t.iaPorDia.ligado ? `${iaHoje} de ${t.iaPorDia.valor} hoje, somando todas as conversas.` : `${iaHoje} hoje, sem limite.`}>
              <Campo rotulo="Mensagens por dia">
                <Input name="valor" type="number" inputMode="numeric" min={1} max={1000} required defaultValue={t.iaPorDia.valor} className="tabular-nums" />
              </Campo>
            </Trava>
            <Trava
              id="iaAtraso"
              ligado={t.iaAtraso.ligado}
              titulo="Espera antes de responder"
              agora={t.iaAtraso.ligado ? `De ${t.iaAtraso.minSeg} a ${t.iaAtraso.maxSeg} segundos, como uma pessoa.` : "Responde em uns 3 segundos."}
            >
              <DeAte min={t.iaAtraso.minSeg} max={t.iaAtraso.maxSeg} nomes={["minSeg", "maxSeg"]} unidade="segundos" minimo={5} />
            </Trava>
          </Grupo>
        )}

        <Grupo titulo="Sempre ligadas">
          <Linha titulo="Lista negra" texto={bot.ligado ? "Mensagem com termo proibido não sai: o bot escreve de novo, e você recebe um aviso antes de enviar." : "Mensagem com termo proibido não sai sem você marcar que quer enviar mesmo assim."}>
            <BotaoLink href="/lista-negra" variant="outline" size="sm">
              Ver lista
            </BotaoLink>
          </Linha>
          <Linha titulo="Pediu para parar" texto="Quem diz que não tem interesse ou pede para parar sai da conversa automática na hora." />
          <Linha titulo="Pediu uma pessoa" texto="Quem pede para falar com gente vem para você." />
          <Linha titulo="Resposta automática do outro lado" texto="Menu e aviso de ausência não recebem resposta." />
        </Grupo>
      </div>
    </div>
  );
}
