import { Check, CheckCheck, ChevronDown, Clock, Mic } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { BotaoTranscrever, PlayerAudio } from "@/components/whatsapp-cliente";

/**
 * Peças da conversa no formato do WhatsApp (o mesmo do pega-oferta): fundo
 * bege/escuro, balão verde para o que saiu, branco para o que chegou, hora e
 * ✓✓ no canto, nota de voz com player e a transcrição embaixo. Quem escreveu
 * (a IA, o robô do cliente) aparece em texto, em cima do balão.
 */

const FUSO = "America/Sao_Paulo";

/** *negrito*, _itálico_, ~riscado~ e links, como o WhatsApp mostra. */
export function TextoWhatsapp({ texto }: { texto: string }) {
  const linhas = texto.split(/\r?\n/);
  return (
    <>
      {linhas.map((linha, i) => (
        <Fragment key={i}>
          {linha.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/\S+)/g).map((parte, j) => {
            if (/^\*[^*]+\*$/.test(parte)) return <strong key={j}>{parte.slice(1, -1)}</strong>;
            if (/^_[^_]+_$/.test(parte)) return <em key={j}>{parte.slice(1, -1)}</em>;
            if (/^~[^~]+~$/.test(parte)) return <s key={j}>{parte.slice(1, -1)}</s>;
            if (/^https?:\/\//.test(parte))
              return (
                <a key={j} href={parte} target="_blank" rel="noreferrer" className="break-all text-[var(--wa-link)] underline">
                  {parte}
                </a>
              );
            return <Fragment key={j}>{parte}</Fragment>;
          })}
          {i < linhas.length - 1 && <br />}
        </Fragment>
      ))}
    </>
  );
}

export const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO });
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: FUSO });

export function rotuloDia(d: Date) {
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86_400_000);
  if (dia(d) === dia(hoje)) return "Hoje";
  if (dia(d) === dia(ontem)) return "Ontem";
  const dias = (hoje.getTime() - d.getTime()) / 86_400_000;
  if (dias < 7) {
    const s = d.toLocaleDateString("pt-BR", { weekday: "long", timeZone: FUSO });
    return s[0].toUpperCase() + s.slice(1);
  }
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSO });
}

export const mesmoDia = (a: Date, b: Date) => dia(a) === dia(b);

/** Aviso no meio da conversa: o dia, uma nota do sistema. */
export function Selo({ children }: { children: ReactNode }) {
  return <p className="mx-auto my-2.5 w-fit max-w-[85%] rounded-[8px] bg-[var(--wa-selo)] px-3 py-1 text-center text-[13px] text-[var(--wa-selo-texto)] [overflow-wrap:anywhere]">{children}</p>;
}

/** Nota do sistema no meio da conversa. Se for longa, a primeira linha resume e o resto abre no toque. */
function Nota({ texto }: { texto: string }) {
  const t = texto.trim();
  const corte = t.indexOf("\n");
  if (corte < 0) return <Selo>{t}</Selo>;
  return (
    <details className="group scroll-mb-4 mx-auto my-2.5 w-fit max-w-[85%] rounded-[8px] bg-[var(--wa-selo)] text-[13px] text-[var(--wa-selo-texto)] [overflow-wrap:anywhere]">
      <summary className="flex items-center justify-center gap-1.5 px-3 py-1 pointer-coarse:min-h-11">
        {t.slice(0, corte)}
        <ChevronDown className="h-3.5 w-3.5 shrink-0 group-open:rotate-180" strokeWidth={1.8} aria-hidden />
      </summary>
      <p className="whitespace-pre-line px-3 pb-2 pt-0.5">{t.slice(corte).trim()}</p>
    </details>
  );
}

export type MsgTela = {
  id: string;
  nossa: boolean;
  texto: string;
  em: Date;
  midia?: string | null;
  midiaUrl?: string | null;
  transcricao?: string | null;
  automatica?: boolean;
  porIa?: boolean;
  autor?: string | null;
  /** Mostra o botão "Transcrever" quando falta a transcrição (só eventos da esteira). */
  podeTranscrever?: boolean;
  /** Ainda não saiu: relógio no lugar do ✓✓. */
  saindo?: boolean;
};
export type Item = MsgTela | { id: string; nota: string; em: Date };

export function Balao({ m, primeiraDoGrupo }: { m: MsgTela; primeiraDoGrupo: boolean }) {
  const audio = m.midia === "audio";
  const rabo = primeiraDoGrupo ? (m.nossa ? "rounded-tr-none" : "rounded-tl-none") : "";
  const cor = m.nossa ? "bg-[var(--wa-enviada)] text-[var(--wa-enviada-texto)]" : "bg-[var(--wa-recebida)] text-[var(--wa-recebida-texto)]";
  const quem = m.automatica ? "Resposta automática" : m.nossa && primeiraDoGrupo ? (m.porIa && !/\bIA\b/.test(m.autor ?? "") ? `${m.autor ?? ""} (IA)`.trim() : m.autor) : null;
  return (
    <div className={`flex ${m.nossa ? "justify-end" : "justify-start"} ${primeiraDoGrupo ? "mt-2.5" : "mt-0.5"}`}>
      <div className={`max-w-[min(480px,86%)] rounded-[10px] ${rabo} ${cor} p-1.5 text-[15px] leading-snug`}>
        {quem && <p className="truncate px-1.5 pb-0.5 pt-0.5 text-[12px] font-medium text-[var(--wa-meta)]">{quem}</p>}
        {audio ? (
          <>
            {m.midiaUrl ? (
              <PlayerAudio src={m.midiaUrl} nossa={m.nossa} />
            ) : (
              <p className="flex items-center gap-1.5 px-1.5 py-1 text-[var(--wa-meta)]">
                <Mic className="h-4 w-4" aria-hidden /> Mensagem de voz
              </p>
            )}
            {m.transcricao ? (
              <p className="px-1.5 pb-0.5 pt-1 text-[14px] leading-snug">
                <TextoWhatsapp texto={m.transcricao} />
              </p>
            ) : m.saindo ? null : m.podeTranscrever && m.midiaUrl ? (
              <BotaoTranscrever eventoId={m.id} />
            ) : (
              <p className="px-1.5 text-[12px] text-[var(--wa-meta)]">
                Sem o texto.{" "}
                <Link href="/conexoes?g=transcricao" className="underline">
                  Ligar transcrição
                </Link>
              </p>
            )}
          </>
        ) : (
          <div className="whitespace-pre-wrap px-1.5 pt-0.5 [overflow-wrap:anywhere]">
            <TextoWhatsapp texto={m.texto} />
          </div>
        )}
        <p className="mt-0.5 flex items-center justify-end gap-1 px-1.5 text-[11px] text-[var(--wa-meta)]">
          {hora(m.em)}
          {m.nossa &&
            (m.saindo ? (
              <Clock className="h-3 w-3" strokeWidth={2.2} aria-label="enviando" />
            ) : m.automatica ? (
              <Check className="h-3.5 w-3.5" aria-label="enviada" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5 text-[var(--wa-check)]" aria-label="enviada" />
            ))}
        </p>
      </div>
    </div>
  );
}

/** Lista de mensagens com separador de dia e agrupamento por autor. `antes` é o que já está logo acima dela. */
export function Linha({ itens, extra, antes }: { itens: Item[]; extra?: ReactNode; antes?: Item }) {
  return (
    <div className="flex flex-col">
      {itens.map((x, i) => {
        const ant = itens[i - 1] ?? antes;
        const novoDia = !ant || !mesmoDia(ant.em, x.em);
        const primeira = novoDia || !ant || "nota" in ant || ("nossa" in x && "nossa" in ant && ant.nossa !== x.nossa);
        return (
          <Fragment key={x.id}>
            {novoDia && <Selo>{rotuloDia(x.em)}</Selo>}
            {"nota" in x ? <Nota texto={x.nota} /> : <Balao m={x} primeiraDoGrupo={primeira} />}
          </Fragment>
        );
      })}
      {extra}
    </div>
  );
}
