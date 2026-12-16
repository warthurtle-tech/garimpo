import { CheckCheckIcon, CheckIcon, ClockIcon, MicIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Marker, MarkerContent } from "@/components/ui/marker";
import { Message, MessageContent } from "@/components/ui/message";
import { MessageScrollerItem } from "@/components/ui/message-scroller";
import { BotaoTranscrever, Nota, PlayerAudio } from "@/components/whatsapp-cliente";
import { cn } from "@/lib/utils";

/**
 * Peças da conversa no formato do WhatsApp (o mesmo do pega-oferta): fundo
 * bege/escuro, balão verde para o que saiu, branco para o que chegou, hora e
 * ✓✓ no canto, nota de voz com player e a transcrição embaixo. Quem escreveu
 * (a IA, o robô do cliente) aparece em texto, em cima do balão.
 *
 * Cada linha (balão, dia, nota) é um MessageScrollerItem, filho direto da área
 * de mensagens (AreaMensagens, em conversa.tsx), que é quem cuida da rolagem.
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
                <a key={j} href={parte} target="_blank" rel="noreferrer" className="break-all text-(--wa-link) underline">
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
export function Selo({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <MessageScrollerItem messageId={id} className="py-1.5">
      <Marker className="justify-center">
        <MarkerContent className="max-w-[85%] rounded-lg bg-(--wa-selo) px-3 py-1 text-center text-(--wa-selo-texto) wrap-anywhere">{children}</MarkerContent>
      </Marker>
    </MessageScrollerItem>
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

function Balao({ m, primeiraDoGrupo }: { m: MsgTela; primeiraDoGrupo: boolean }) {
  const lado = m.nossa ? "end" : "start";
  const quem = m.automatica ? "Resposta automática" : m.nossa && primeiraDoGrupo ? (m.porIa && !/\bIA\b/.test(m.autor ?? "") ? `${m.autor ?? ""} (IA)`.trim() : m.autor) : null;
  return (
    <MessageScrollerItem messageId={m.id} className={primeiraDoGrupo ? "pt-2.5" : "pt-0.5"}>
      <Message align={lado}>
        <MessageContent>
          <Bubble variant={m.nossa ? "enviada" : "recebida"} align={lado} className="max-w-[min(480px,86%)]">
            <BubbleContent className={cn("flex flex-col gap-0.5 py-1.5 leading-snug", primeiraDoGrupo && (m.nossa ? "rounded-tr-none" : "rounded-tl-none"))}>
              {quem && <span className="truncate text-xs font-medium text-(--wa-meta)">{quem}</span>}
              {m.midia === "audio" ? (
                <>
                  {m.midiaUrl ? (
                    <PlayerAudio src={m.midiaUrl} nossa={m.nossa} />
                  ) : (
                    <span className="flex items-center gap-1.5 py-1 text-(--wa-meta)">
                      <MicIcon className="size-4" aria-hidden /> Mensagem de voz
                    </span>
                  )}
                  {m.transcricao && (
                    <div className="wrap-anywhere">
                      <TextoWhatsapp texto={m.transcricao} />
                    </div>
                  )}
                </>
              ) : (
                <div className="whitespace-pre-wrap wrap-anywhere">
                  <TextoWhatsapp texto={m.texto} />
                </div>
              )}
              <div className="flex items-center justify-end gap-3 text-xs text-(--wa-meta)">
                {m.midia === "audio" &&
                  !m.transcricao &&
                  !m.saindo &&
                  (m.podeTranscrever && m.midiaUrl ? (
                    <BotaoTranscrever eventoId={m.id} />
                  ) : (
                    <p className="min-w-0 flex-1">
                      Sem o texto.{" "}
                      <Link href="/conexoes?g=transcricao" className="underline">
                        Ligar transcrição
                      </Link>
                    </p>
                  ))}
                <span className="flex shrink-0 items-center gap-1 tabular-nums">
                  {hora(m.em)}
                  {m.nossa &&
                    (m.saindo ? (
                      <ClockIcon className="size-3" aria-label="enviando" />
                    ) : m.automatica ? (
                      <CheckIcon className="size-3.5" aria-label="enviada" />
                    ) : (
                      <CheckCheckIcon className="size-3.5 text-(--wa-check)" aria-label="enviada" />
                    ))}
                </span>
              </div>
            </BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    </MessageScrollerItem>
  );
}

/** As mensagens, com separador de dia e agrupadas por quem escreveu. `antes` é o que já está logo acima delas. */
export function Mensagens({ itens, antes }: { itens: Item[]; antes?: Item }) {
  return itens.map((x, i) => {
    const ant = itens[i - 1] ?? antes;
    const novoDia = !ant || !mesmoDia(ant.em, x.em);
    const primeira = novoDia || !ant || "nota" in ant || ("nossa" in x && "nossa" in ant && ant.nossa !== x.nossa);
    return (
      <Fragment key={x.id}>
        {novoDia && <Selo>{rotuloDia(x.em)}</Selo>}
        {"nota" in x ? <Nota id={x.id} texto={x.nota} /> : <Balao m={x} primeiraDoGrupo={primeira} />}
      </Fragment>
    );
  });
}
