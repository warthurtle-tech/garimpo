"use client";

import { AudioLines, ArrowDown, Headphones, Link2, LoaderCircle, Mic, Plus, SendHorizontal, Sparkles, Trash2, X } from "lucide-react";
import { useActionState, useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";

import { enviarGravacao, iaEscreveEManda, ouvirPrevia, sugerirComIa } from "@/acoes/conversas";
import type { Resultado } from "@/components/cliente";
import { mmss, Ondas, useGravador } from "@/components/gravador";
import { MenuAcoes } from "@/components/menu-acoes";

/**
 * Mantém a conversa na última mensagem. Se você subiu para ler o que é antigo,
 * não puxa a tela: avisa que chegou mensagem e espera o toque.
 */
export function RolarFim({ chave }: { chave: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const primeira = useRef(true);
  const [nova, setNova] = useState(false);
  const area = () => ref.current?.closest<HTMLElement>("[data-mensagens]") ?? null;
  const descer = () => {
    const a = area();
    if (a) a.scrollTop = a.scrollHeight;
    setNova(false);
  };
  useLayoutEffect(() => {
    const a = area();
    if (!a) return;
    const perto = a.scrollHeight - a.scrollTop - a.clientHeight < 240;
    if (primeira.current || perto) descer();
    else setNova(true);
    primeira.current = false;
  }, [chave]);
  useEffect(() => {
    const a = area();
    if (!a) return;
    let noFim = true;
    const ver = () => {
      noFim = a.scrollHeight - a.scrollTop - a.clientHeight < 40;
      if (noFim) setNova(false);
    };
    // Teclado abriu ou a caixa de escrever cresceu: a última mensagem continua à vista.
    const tamanho = new ResizeObserver(() => noFim && descer());
    ver();
    a.addEventListener("scroll", ver, { passive: true });
    tamanho.observe(a);
    return () => {
      a.removeEventListener("scroll", ver);
      tamanho.disconnect();
    };
  }, []);
  return (
    <div ref={ref} className="sticky bottom-3 flex h-0 items-end justify-center">
      {nova && (
        <button type="button" onClick={descer} className="btn btn-acao btn-sm">
          <ArrowDown className="h-4 w-4" aria-hidden /> Mensagem nova
        </button>
      )}
    </div>
  );
}

/** Abrir a conversa marca como lida: refaz a tela uma vez, para a conta do menu baixar na hora. */
export function BaixarConta() {
  const router = useRouter();
  useEffect(() => router.refresh(), [router]);
  return null;
}

type Modo = "escrever" | "ia";

/** O que foi digitado e não enviado fica guardado nesta aba, por conversa. */
const chaveTexto = (id: string) => `garimpo:digitando:${id}`;

/**
 * Caixa de mensagem. No centro, escrever e mandar; com o campo vazio, gravar um
 * áudio ou pedir uma sugestão. No "+", o resto: pedir para a IA escrever e
 * mandar, mandar o texto como áudio e colocar o link da prévia.
 */
export function Escrever({
  acao,
  negocioId,
  conversaId,
  previa,
  temVoz = false,
  temIa = false,
}: {
  acao: (antes: Resultado, f: FormData) => Promise<Resultado>;
  negocioId?: string;
  conversaId?: string;
  /** Link da prévia pronta deste negócio. */
  previa?: string | null;
  temVoz?: boolean;
  temIa?: boolean;
}) {
  const podeIa = temIa && !!negocioId;
  const guarda = chaveTexto(negocioId ?? conversaId ?? "");
  const [modo, setModo] = useState<Modo>("escrever");
  const [rEscrever, enviar] = useActionState(acao, null);
  const [rIa, pedirIa] = useActionState(negocioId ? iaEscreveEManda.bind(null, negocioId) : async () => null, null);
  const [texto, setTexto] = useState("");
  const [comoVoz, setComoVoz] = useState(false);
  const [erro, setErro] = useState<{ texto: string; listaNegra?: boolean } | null>(null);
  const [ouvir, setOuvir] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const g = useGravador();
  const r = modo === "ia" ? rIa : rEscrever;
  const vazio = !texto.trim();

  useEffect(() => {
    const t = sessionStorage.getItem(guarda);
    if (t) setTexto(t);
  }, [guarda]);
  const escrever = (t: string) => {
    setTexto(t);
    try {
      if (t) sessionStorage.setItem(guarda, t);
      else sessionStorage.removeItem(guarda);
    } catch {
      /* sem armazenamento */
    }
  };
  const focar = () => requestAnimationFrame(() => area.current?.focus());

  useEffect(() => {
    if (!r) return;
    if (r.ok) {
      escrever("");
      setErro(null);
      setOuvir(null);
      setModo("escrever");
      router.refresh();
    } else setErro({ texto: r.mensagem ?? "Não saiu. Tente de novo.", listaNegra: r.dados?.listaNegra === true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = "0px";
    a.style.height = `${Math.min(160, a.scrollHeight)}px`;
  }, [texto, g.gravando]);

  async function mandarGravacao() {
    const b = await g.parar();
    if (!b) return;
    const f = new FormData();
    f.append("gravacao", new File([b], `voz.${b.type.includes("ogg") ? "ogg" : b.type.includes("mp4") ? "m4a" : "webm"}`, { type: b.type }));
    iniciar(async () => {
      setErro(null);
      const res = await enviarGravacao({ negocioId, conversaId }, null, f);
      if (res?.ok) router.refresh();
      else setErro({ texto: res?.mensagem ?? "O áudio não saiu. Grave de novo." });
    });
  }

  const sugerir = () =>
    iniciar(async () => {
      setErro(null);
      const s = await sugerirComIa(negocioId!).catch(() => null);
      if (s?.ok && typeof s.dados?.texto === "string") escrever(s.dados.texto);
      else setErro({ texto: s?.mensagem ?? "A IA não respondeu. Tente de novo." });
      focar();
    });

  const falha = erro ?? (g.erro ? { texto: g.erro, listaNegra: false } : null);
  const redondo = "grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full transition-transform duration-100 active:scale-95 disabled:opacity-50 pointer-coarse:h-11 pointer-coarse:w-11";

  return (
    <div className="shrink-0 border-t border-linha bg-superficie px-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3 sm:px-4">
      <div className="mx-auto max-w-[820px]">
        {falha && (
          <div role="alert" className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-erro-suave px-3 py-2 text-[14px] text-erro">
            <span className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">{falha.texto}</span>
            {falha.listaNegra && !vazio && (
              <button type="submit" form="caixa-mensagem" name="forcar" value="1" className="btn btn-perigo btn-sm">
                Enviar mesmo assim
              </button>
            )}
          </div>
        )}
        {modo === "ia" && (
          <Faixa icone={<Sparkles className="h-4 w-4" aria-hidden />} texto="Diga o que falar. A IA escreve no tom da conversa e já manda." aoFechar={() => setModo("escrever")} />
        )}
        {comoVoz && (
          <Faixa icone={<AudioLines className="h-4 w-4" aria-hidden />} texto="Vai como áudio, na voz ligada em Conexões." aoFechar={() => (setComoVoz(false), setOuvir(null))}>
            {modo === "escrever" && (
              <button
                type="button"
                className="btn btn-linha btn-sm"
                disabled={vazio || ocupado}
                onClick={() =>
                  iniciar(async () => {
                    const o = await ouvirPrevia(texto).catch(() => null);
                    if (o?.ok && typeof o.dados?.url === "string") setOuvir(o.dados.url);
                    else setErro({ texto: o?.mensagem ?? "Não deu para gerar a voz. Tente de novo." });
                  })
                }
              >
                <Headphones className="h-4 w-4" aria-hidden /> Ouvir antes
              </button>
            )}
          </Faixa>
        )}
        {ouvir && <audio src={ouvir} controls autoPlay className="mb-2 h-10 w-full" />}

        {g.gravando ? (
          <div className="flex items-center gap-2">
            <button type="button" onClick={g.cancelar} aria-label="Descartar gravação" title="Descartar gravação" className={`${redondo} text-erro hover:bg-erro-suave`}>
              <Trash2 className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <div className="flex h-10 min-w-0 flex-1 items-center gap-3 rounded-[20px] border border-linha-forte px-4 pointer-coarse:h-11">
              <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-erro" aria-hidden />
              <span className="num w-10 shrink-0 text-[14px]">{mmss(g.segundos)}</span>
              <Ondas nivel={g.nivel} />
            </div>
            <button type="button" onClick={mandarGravacao} aria-label="Enviar áudio" title="Enviar áudio" className={`${redondo} bg-[var(--wa-verde)] text-[var(--wa-verde-texto)]`}>
              <SendHorizontal className="h-[18px] w-[18px]" />
            </button>
          </div>
        ) : (
          <form ref={form} id="caixa-mensagem" action={modo === "ia" ? pedirIa : enviar} className="flex items-end gap-2">
            <input type="hidden" name="audio" value={comoVoz ? "1" : ""} />
            {(podeIa || temVoz || previa) && (
              <MenuAcoes rotulo={<Plus className="h-5 w-5" strokeWidth={1.8} />} nome="Mais opções de envio" botao={`${redondo} text-tinta-2 hover:bg-realce`}>
                {podeIa && modo !== "ia" && (
                  <button type="button" onClick={() => (setModo("ia"), setErro(null), focar())}>
                    <Sparkles className="h-4 w-4 text-tinta-3" aria-hidden /> Pedir para a IA escrever e mandar
                  </button>
                )}
                {temVoz && !comoVoz && (
                  <button type="button" onClick={() => (setComoVoz(true), focar())}>
                    <AudioLines className="h-4 w-4 text-tinta-3" aria-hidden /> Mandar o texto como áudio
                  </button>
                )}
                {previa && (
                  <button type="button" onClick={() => (escrever(texto.trim() ? `${texto.trim()} ${previa}` : `Fiz uma prévia para vocês: ${previa}`), setModo("escrever"), focar())}>
                    <Link2 className="h-4 w-4 text-tinta-3" aria-hidden /> Colocar o link da prévia
                  </button>
                )}
              </MenuAcoes>
            )}
            <div className="flex min-w-0 flex-1 items-end rounded-[20px] border border-linha-forte bg-superficie pl-4 pr-1 focus-within:border-foco">
              <textarea
                ref={area}
                name={modo === "ia" ? "instrucao" : "texto"}
                rows={1}
                value={texto}
                enterKeyHint="send"
                onChange={(e) => escrever(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!vazio) form.current?.requestSubmit();
                  }
                }}
                aria-label={modo === "ia" ? "O que a IA deve falar" : "Mensagem"}
                placeholder={modo === "ia" ? "Ex.: confirma o valor" : comoVoz ? "O que a voz vai falar" : "Mensagem"}
                className="max-h-40 min-h-[38px] w-full min-w-0 resize-none bg-transparent py-[7px] text-[15px] leading-6 outline-none placeholder:text-tinta-3 pointer-coarse:min-h-[42px] pointer-coarse:py-[9px] pointer-coarse:text-[16px]"
              />
              {podeIa && vazio && modo === "escrever" && (
                <button type="button" onClick={sugerir} disabled={ocupado} title="A IA escreve aqui e você confere antes de enviar" className="mb-[3px] inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-tinta-2 hover:bg-realce disabled:opacity-60 pointer-coarse:h-9">
                  {ocupado ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
                  {ocupado ? "Escrevendo…" : "Sugerir"}
                </button>
              )}
            </div>
            {vazio && modo === "escrever" ? (
              <button type="button" onClick={() => (setErro(null), void g.iniciar())} disabled={ocupado} aria-label="Gravar áudio" title="Gravar áudio" className={`${redondo} bg-[var(--wa-verde)] text-[var(--wa-verde-texto)]`}>
                <Mic className="h-[19px] w-[19px]" />
              </button>
            ) : (
              <BotaoEnviar ia={modo === "ia"} vazio={vazio} className={`${redondo} bg-[var(--wa-verde)] text-[var(--wa-verde-texto)]`} />
            )}
          </form>
        )}
      </div>
    </div>
  );
}

/** Diz em que modo a caixa está e deixa voltar. */
function Faixa({ icone, texto, aoFechar, children }: { icone: ReactNode; texto: string; aoFechar: () => void; children?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-2 text-[13px] text-tinta-2">
      <span className="text-tinta-3">{icone}</span>
      <span className="min-w-0 flex-1">{texto}</span>
      {children}
      <button type="button" onClick={aoFechar} className="btn btn-fantasma btn-sm btn-icone" aria-label="Cancelar" title="Cancelar">
        <X className="h-4 w-4" strokeWidth={1.8} />
      </button>
    </div>
  );
}

function BotaoEnviar({ ia, vazio, className }: { ia: boolean; vazio: boolean; className: string }) {
  const { pending } = useFormStatus();
  const nome = pending ? "Enviando" : ia ? "Pedir para a IA escrever e mandar" : "Enviar";
  return (
    <button type="submit" disabled={pending || vazio} aria-label={nome} title={nome} aria-busy={pending} className={className}>
      {pending ? <LoaderCircle className="h-[18px] w-[18px] animate-spin" /> : <SendHorizontal className="h-[18px] w-[18px]" />}
    </button>
  );
}
