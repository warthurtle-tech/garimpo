"use client";

import { ChevronDownIcon, PauseIcon, PlayIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition, type CSSProperties, type RefObject } from "react";

import { decidirRascunho, transcreverDeNovo } from "@/acoes/conversas";
import { Enviar, SEM_RESPOSTA, useFormulario } from "@/components/cliente";
import { Caixinha } from "@/components/escolhas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { FieldError } from "@/components/ui/field";
import { Marker, MarkerContent } from "@/components/ui/marker";
import { MessageScrollerItem, useMessageScroller } from "@/components/ui/message-scroller";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";

const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

/** Caixa que cresce com o texto. O CSS já faz isso (field-sizing); aqui é para o navegador que ainda não sabe. */
export function useCrescer(caixa: RefObject<HTMLTextAreaElement | null>, texto: unknown) {
  useLayoutEffect(() => {
    const a = caixa.current;
    if (!a || CSS.supports("field-sizing", "content")) return;
    a.style.height = "0px";
    a.style.height = `${a.scrollHeight + 2}px`;
  }, [caixa, texto]);
}

/** Nota do sistema no meio da conversa. Se for longa, a primeira linha resume e o resto abre no toque. */
export function Nota({ id, texto }: { id: string; texto: string }) {
  const [aberta, setAberta] = useState(false);
  const { scrollToMessage } = useMessageScroller();
  // Abriu: aparece inteira, sem você precisar rolar.
  useLayoutEffect(() => {
    if (aberta) scrollToMessage(id, { align: "nearest", scrollMargin: 12 });
  }, [aberta, id, scrollToMessage]);
  const t = texto.trim();
  const corte = t.indexOf("\n");
  return (
    <MessageScrollerItem messageId={id} className="py-1.5">
      <Marker className="justify-center">
        <MarkerContent className="max-w-[85%] rounded-lg bg-(--wa-selo) text-center text-(--wa-selo-texto) wrap-anywhere">
          {corte < 0 ? (
            <span className="block px-3 py-1">{t}</span>
          ) : (
            <Collapsible open={aberta} onOpenChange={setAberta}>
              <CollapsibleTrigger className="group/nota flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11">
                {t.slice(0, corte)}
                <ChevronDownIcon className="size-3.5 shrink-0 group-aria-expanded/nota:rotate-180" aria-hidden />
              </CollapsibleTrigger>
              <CollapsibleContent className="px-3 pt-0.5 pb-2 text-left whitespace-pre-line">{t.slice(corte).trim()}</CollapsibleContent>
            </Collapsible>
          )}
        </MarkerContent>
      </Marker>
    </MessageScrollerItem>
  );
}

/** Player de nota de voz no jeito do WhatsApp: play, barrinha, duração. */
export function PlayerAudio({ src, nossa }: { src: string; nossa: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [tocando, setTocando] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [erro, setErro] = useState(false);
  const [vel, setVel] = useState(1);

  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    const t = () => setPos(a.currentTime);
    const d = () => {
      // ogg às vezes chega com duração Infinity: força o navegador a medir.
      if (a.duration === Infinity) {
        a.currentTime = 1e9;
        a.ondurationchange = () => {
          a.ondurationchange = null;
          a.currentTime = 0;
          setDur(a.duration);
        };
      } else setDur(a.duration);
    };
    const fim = () => {
      setTocando(false);
      setPos(0);
    };
    a.addEventListener("timeupdate", t);
    a.addEventListener("loadedmetadata", d);
    // Metadados já carregados antes do efeito (cache): mede agora.
    if (a.readyState >= 1) d();
    a.addEventListener("ended", fim);
    a.addEventListener("error", () => setErro(true));
    return () => {
      a.removeEventListener("timeupdate", t);
      a.removeEventListener("loadedmetadata", d);
      a.removeEventListener("ended", fim);
    };
  }, []);

  const alternar = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) void a.play().then(() => setTocando(true)).catch(() => setErro(true));
    else {
      a.pause();
      setTocando(false);
    }
  };
  // As cores da barra e dos botões são as do balão, não as do painel.
  const cores = { "--primary": nossa ? "var(--wa-check)" : "var(--wa-ok)", "--muted": "color-mix(in oklab, var(--wa-meta) 30%, transparent)" } as CSSProperties;
  return (
    <div className="flex w-[min(280px,62vw)] items-center gap-2 py-0.5" style={cores}>
      <audio ref={ref} src={src} preload="metadata" />
      <Button variant="ghost" size="icon" onClick={alternar} disabled={erro} aria-label={tocando ? "Pausar áudio" : "Ouvir áudio"} className="-ml-2 rounded-full text-(--wa-meta) hover:text-current">
        {tocando ? <PauseIcon className="size-5 fill-current" /> : <PlayIcon className="size-5 translate-x-px fill-current" />}
      </Button>
      {erro ? (
        <p className="text-(--wa-meta)">Este áudio não está mais disponível.</p>
      ) : (
        <>
          <Slider
            className="min-w-0 flex-1"
            max={dur || 1}
            step={0.1}
            value={[Math.min(pos, dur || 1)]}
            disabled={!dur}
            thumbProps={{ "aria-label": "Posição do áudio", getAriaValueText: () => `${mmss(pos)} de ${mmss(dur)}` }}
            onValueChange={(v) => {
              const t = Array.isArray(v) ? v[0]! : (v as number);
              setPos(t);
              if (ref.current) ref.current.currentTime = t;
            }}
          />
          <span className="w-8 shrink-0 text-right text-xs text-(--wa-meta) tabular-nums">{mmss(tocando || pos ? pos : dur)}</span>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Velocidade ${vel}×. Trocar`}
            className="-mr-1.5 w-9 px-0 text-xs text-(--wa-meta) tabular-nums hover:text-current"
            onClick={() => {
              const n = vel === 1 ? 1.5 : vel === 1.5 ? 2 : 1;
              setVel(n);
              if (ref.current) ref.current.playbackRate = n;
            }}
          >
            {vel.toLocaleString("pt-BR")}×
          </Button>
        </>
      )}
    </div>
  );
}

export function BotaoTranscrever({ eventoId }: { eventoId: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [rodando, iniciar] = useTransition();
  const router = useRouter();
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
      <Button
        variant="link"
        size="xs"
        disabled={rodando}
        className="px-0 text-(--wa-link) underline underline-offset-2 pointer-coarse:h-9"
        onClick={() =>
          iniciar(async () => {
            const x = await transcreverDeNovo(eventoId).catch(() => ({ ok: false, mensagem: SEM_RESPOSTA }));
            setErro(x?.ok ? null : (x?.mensagem ?? "Não deu. Tente de novo."));
            if (x?.ok) router.refresh();
          })
        }
      >
        {rodando ? "Transcrevendo…" : "Passar para texto"}
      </Button>
      {erro && (
        <span role="alert" className="text-xs text-destructive">
          {erro}
        </span>
      )}
    </div>
  );
}

/** Rascunho da IA: você lê, muda o que quiser e envia (ou descarta). */
export function Rascunho({ id, texto, motivo, temVoz }: { id: string; texto: string; motivo: string | null; temVoz: boolean }) {
  const { ref, estado: r, despachar } = useFormulario((antes, f) => decidirRascunho(id, f.get("acao") === "descartar" ? "descartar" : "enviar", antes, f));
  const [valor, setValor] = useState(texto);
  const area = useRef<HTMLTextAreaElement>(null);
  useCrescer(area, valor);
  // O texto cresceu ou entrou um aviso: o Enviar continua à vista.
  const mudou = valor !== texto || !!r;
  useLayoutEffect(() => {
    if (mudou) ref.current?.scrollIntoView({ block: "nearest" });
  }, [ref, mudou, valor, r]);
  const router = useRouter();
  useEffect(() => {
    if (r?.ok) router.refresh();
  }, [r, router]);
  return (
    <MessageScrollerItem messageId={id} className="flex justify-end pt-3">
      <form ref={ref} action={despachar} className="w-[min(480px,92%)] scroll-mb-4">
        <Card size="sm" className="gap-3">
          <CardHeader>
            <CardTitle render={<h3 />}>Rascunho da IA, ainda não enviado</CardTitle>
            {motivo && <CardDescription>{motivo}</CardDescription>}
          </CardHeader>
          <CardContent className="gap-2">
            <Textarea ref={area} name="texto" value={valor} onChange={(e) => setValor(e.target.value)} aria-label="Texto do rascunho" className="max-h-80" />
            {temVoz && <Caixinha name="audio">Mandar como áudio</Caixinha>}
            {r && !r.ok && <FieldError>{r.mensagem}</FieldError>}
          </CardContent>
          <CardFooter className="gap-2">
            <Enviar name="acao" value="enviar" size="sm" pendente="Enviando…">
              Enviar
            </Enviar>
            <Button type="submit" name="acao" value="descartar" variant="ghost" size="sm">
              Descartar
            </Button>
          </CardFooter>
        </Card>
      </form>
    </MessageScrollerItem>
  );
}
