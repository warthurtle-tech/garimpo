"use client";

import { Pause, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";

import { decidirRascunho, transcreverDeNovo } from "@/acoes/conversas";
import { Enviar, useFormulario } from "@/components/cliente";

const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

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
  // A barra de tempo é um controle de verdade: arrasta, e as setas do teclado andam.
  return (
    <div className="flex w-[min(280px,66vw)] items-center gap-1.5 py-1 pr-1.5">
      <audio ref={ref} src={src} preload="metadata" />
      <button type="button" onClick={alternar} disabled={erro} aria-label={tocando ? "Pausar áudio" : "Ouvir áudio"} className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--wa-selo-texto)] transition-transform duration-100 active:scale-95 disabled:opacity-40">
        {tocando ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 translate-x-px fill-current" />}
      </button>
      {erro ? (
        <p className="text-[13px] text-[var(--wa-meta)]">Este áudio não está mais disponível.</p>
      ) : (
        <>
          <input
            type="range"
            min={0}
            max={dur || 1}
            step={0.1}
            value={Math.min(pos, dur || 1)}
            disabled={!dur}
            aria-label="Posição do áudio"
            aria-valuetext={`${mmss(pos)} de ${mmss(dur)}`}
            onChange={(e) => {
              const t = Number(e.target.value);
              setPos(t);
              if (ref.current) ref.current.currentTime = t;
            }}
            className="h-5 min-w-0 flex-1 cursor-pointer"
            style={{ accentColor: nossa ? "var(--wa-check)" : "var(--wa-ok)" }}
          />
          <span className="num w-9 shrink-0 text-right text-[12px] text-[var(--wa-meta)]">{mmss(tocando || pos ? pos : dur)}</span>
          <button
            type="button"
            aria-label={`Velocidade ${vel}×. Trocar`}
            className="num h-8 w-9 shrink-0 cursor-pointer rounded-md text-[12px] font-medium text-[var(--wa-meta)]"
            onClick={() => {
              const n = vel === 1 ? 1.5 : vel === 1.5 ? 2 : 1;
              setVel(n);
              if (ref.current) ref.current.playbackRate = n;
            }}
          >
            {vel.toLocaleString("pt-BR")}×
          </button>
        </>
      )}
    </div>
  );
}

export function BotaoTranscrever({ eventoId }: { eventoId: string }) {
  const [r, setR] = useState<string | null>(null);
  const [rodando, iniciar] = useTransition();
  const router = useRouter();
  return (
    <span className="flex flex-wrap items-center gap-2 px-1.5 pt-1 text-[12px]">
      <button
        type="button"
        disabled={rodando}
        className="cursor-pointer py-1 font-medium text-[var(--wa-link)] underline underline-offset-2 disabled:opacity-60"
        onClick={() =>
          iniciar(async () => {
            const x = await transcreverDeNovo(eventoId);
            setR(x?.ok ? null : (x?.mensagem ?? "Não deu. Tente de novo."));
            if (x?.ok) router.refresh();
          })
        }
      >
        {rodando ? "Transcrevendo…" : "Passar para texto"}
      </button>
      {r && <span className="text-erro">{r}</span>}
    </span>
  );
}

/** Rascunho da IA: você lê, muda o que quiser e envia (ou descarta). */
export function Rascunho({ id, texto, motivo, temVoz }: { id: string; texto: string; motivo: string | null; temVoz: boolean }) {
  const { ref, estado: r, despachar } = useFormulario((antes, f) => decidirRascunho(id, f.get("acao") === "descartar" ? "descartar" : "enviar", antes, f));
  const [valor, setValor] = useState(texto);
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = "0px";
    a.style.height = `${Math.min(320, a.scrollHeight + 2)}px`;
  }, [valor]);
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
    <div className="mt-3 flex justify-end">
      <form ref={ref} action={despachar} className="w-[min(480px,92%)] scroll-mb-4 rounded-[10px] border border-linha-forte bg-superficie p-3 text-tinta">
        <p className="text-[13px] font-medium text-tinta-2">Rascunho da IA, ainda não enviado</p>
        <textarea ref={area} name="texto" value={valor} onChange={(e) => setValor(e.target.value)} rows={2} aria-label="Texto do rascunho" className="campo mt-2 resize-none" />
        {motivo && <p className="mt-1.5 text-[13px] text-tinta-3">{motivo}</p>}
        {r && !r.ok && (
          <p role="alert" className="mt-1.5 text-[13px] text-erro">
            {r.mensagem}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Enviar name="acao" value="enviar" className="btn btn-acao btn-sm" pendente="Enviando…">
            Enviar
          </Enviar>
          <button name="acao" value="descartar" className="btn btn-fantasma btn-sm">
            Descartar
          </button>
          {temVoz && (
            <label className="ml-auto flex cursor-pointer items-center gap-2 text-[13px] text-tinta-2">
              <input type="checkbox" name="audio" value="1" className="caixinha" /> Mandar como áudio
            </label>
          )}
        </div>
      </form>
    </div>
  );
}
