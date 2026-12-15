"use client";

import { AudioLines, ArrowDown, Headphones, Link2, LoaderCircle, Mic, Plus, SendHorizontal, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { enviarGravacao, iaEscreveEManda, ouvirPrevia, sugerirComIa } from "@/acoes/conversas";
import { chegaram, lerCaixa, mandar, mudarCaixa, useCaixa, type Falha, type Modo } from "@/components/caixa-mensagem";
import type { Resultado } from "@/components/cliente";
import { mmss, Ondas, useGravador } from "@/components/gravador";
import { MenuAcoes } from "@/components/menu-acoes";
import { Linha, type Item } from "@/components/whatsapp";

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
    let altura = a.clientHeight;
    const ver = () => {
      // A área acabou de mudar de tamanho: isso não é você rolando.
      if (a.clientHeight !== altura) return;
      noFim = a.scrollHeight - a.scrollTop - a.clientHeight < 40;
      if (noFim) setNova(false);
    };
    // Teclado abriu, entrou um aviso ou a caixa de escrever cresceu: a última mensagem continua à vista.
    const tamanho = new ResizeObserver(() => {
      altura = a.clientHeight;
      if (noFim) descer();
    });
    // Abriu uma nota: ela aparece inteira, sem você precisar rolar.
    const abriu = ({ target }: Event) => target instanceof HTMLDetailsElement && target.open && target.scrollIntoView({ block: "nearest" });
    ver();
    a.addEventListener("scroll", ver, { passive: true });
    a.addEventListener("toggle", abriu, true);
    tamanho.observe(a);
    return () => {
      a.removeEventListener("scroll", ver);
      a.removeEventListener("toggle", abriu, true);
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

/** O que você mandou aparece na conversa na hora, com um relógio, até o WhatsApp soltar. */
export function Saindo({ conversa, autor, antes, registros }: { conversa: string; autor: string | null; antes?: Item; registros: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const vista = useRef(0);
  const saindo = useCaixa(conversa).saindo.filter((x) => !x.registro || !registros.includes(x.registro));
  const ultima = saindo.at(-1)?.id ?? 0;
  useEffect(() => chegaram(conversa, registros), [conversa, registros]);
  // Mandou: a conversa desce até ela, mesmo se você estava lendo o começo.
  useLayoutEffect(() => {
    const a = ref.current?.closest("[data-mensagens]");
    if (a && ultima > vista.current) a.scrollTop = a.scrollHeight;
    vista.current = Math.max(vista.current, ultima);
  }, [ultima]);
  return (
    <div ref={ref}>
      <Linha antes={antes} itens={saindo.map((x) => ({ id: String(x.id), nossa: true, texto: x.texto, em: x.em, autor, midia: x.audio ? "audio" : null, midiaUrl: x.audio, saindo: !x.registro }))} />
    </div>
  );
}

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
  const conversa = negocioId ?? conversaId ?? "";
  const { texto, modo, erro } = useCaixa(conversa);
  const [comoVoz, setComoVoz] = useState(false);
  const [ouvir, setOuvir] = useState<string | null>(null);
  const [sugerindo, pedirSugestao] = useTransition();
  const [gerando, gerarVoz] = useTransition();
  const mandouEm = useRef(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const g = useGravador();
  const vazio = !texto.trim();

  const escrever = (t: string) => mudarCaixa(conversa, { texto: t });
  const setModo = (m: Modo) => mudarCaixa(conversa, { modo: m });
  const setErro = (t: string | null) => mudarCaixa(conversa, { erro: t ? { texto: t } : null });
  const focar = () => requestAnimationFrame(() => area.current?.focus());

  function enviar(forcar = false) {
    const c = lerCaixa(conversa);
    if (!c.texto.trim()) return;
    const f = new FormData();
    f.set(c.modo === "ia" ? "instrucao" : "texto", c.texto);
    if (comoVoz) f.set("audio", "1");
    if (forcar) f.set("forcar", "1");
    mandouEm.current = Date.now();
    setOuvir(null);
    mandar(conversa, c, () => (c.modo === "ia" && negocioId ? iaEscreveEManda(negocioId, null, f) : acao(null, f)), () => router.refresh());
  }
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
    mandar(conversa, { texto: "", modo: "escrever", audio: URL.createObjectURL(b) }, () => enviarGravacao({ negocioId, conversaId }, null, f), () => router.refresh());
  }

  function sugerir() {
    setErro(null);
    pedirSugestao(async () => {
      const s = await sugerirComIa(negocioId!).catch(() => null);
      const jaEscrito = lerCaixa(conversa).texto.trim();
      if (s?.ok && typeof s.dados?.texto === "string") escrever(jaEscrito ? `${jaEscrito}\n${s.dados.texto}` : s.dados.texto);
      else setErro(s?.mensagem ?? "A IA não respondeu. Tente de novo.");
      focar();
    });
  }

  const falha: Falha | null = erro ?? (g.erro ? { texto: g.erro } : null);
  const nomeEnviar = modo === "ia" ? "Pedir para a IA escrever e mandar" : "Enviar";
  const redondo = "grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full transition-transform duration-100 active:scale-95 disabled:opacity-50 pointer-coarse:h-11 pointer-coarse:w-11";

  return (
    <div className="shrink-0 border-t border-linha bg-superficie px-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3 sm:px-4">
      <div className="mx-auto max-w-[820px]">
        {falha && (
          <div role="alert" className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-erro-suave px-3 py-2 text-[14px] text-erro">
            <span className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">{falha.texto}</span>
            {falha.listaNegra && !vazio && (
              <button type="button" onClick={() => (enviar(true), focar())} className="btn btn-perigo btn-sm">
                Enviar mesmo assim
              </button>
            )}
            {falha.repetir && (
              <button type="button" onClick={falha.repetir} className="btn btn-linha btn-sm">
                Tentar de novo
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
                disabled={vazio || gerando}
                onClick={() =>
                  gerarVoz(async () => {
                    const o = await ouvirPrevia(texto).catch(() => null);
                    if (o?.ok && typeof o.dados?.url === "string") setOuvir(o.dados.url);
                    else setErro(o?.mensagem ?? "Não deu para gerar a voz. Tente de novo.");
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
              <span className="ponto bg-erro" aria-hidden />
              <span className="num w-10 shrink-0 text-[14px]">{mmss(g.segundos)}</span>
              <Ondas nivel={g.nivel} />
            </div>
            <button type="button" onClick={mandarGravacao} aria-label="Enviar áudio" title="Enviar áudio" className={`${redondo} bg-[var(--wa-verde)] text-[var(--wa-verde-texto)]`}>
              <SendHorizontal className="h-[18px] w-[18px]" />
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => (e.preventDefault(), enviar())} className="flex items-end gap-2">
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
                rows={1}
                value={texto}
                enterKeyHint="send"
                onChange={(e) => escrever(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    enviar();
                  }
                }}
                aria-label={modo === "ia" ? "O que a IA deve falar" : "Mensagem"}
                placeholder={modo === "ia" ? "Ex.: confirma o valor" : comoVoz ? "O que a voz vai falar" : "Mensagem"}
                className="max-h-40 min-h-[38px] w-full min-w-0 resize-none bg-transparent py-[7px] text-[15px] leading-6 outline-none placeholder:text-tinta-3 pointer-coarse:min-h-[42px] pointer-coarse:py-[9px] pointer-coarse:text-[16px]"
              />
              {podeIa && vazio && modo === "escrever" && (
                <button type="button" onClick={sugerir} disabled={sugerindo} title="A IA escreve aqui e você confere antes de enviar" className="mb-[3px] inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-tinta-2 hover:bg-realce disabled:opacity-60 pointer-coarse:h-9">
                  {sugerindo ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
                  {sugerindo ? "Escrevendo…" : "Sugerir"}
                </button>
              )}
            </div>
            {vazio && modo === "escrever" ? (
              <button
                type="button"
                onClick={() => {
                  // O microfone entra no lugar do Enviar: um segundo toque apressado não começa a gravar.
                  if (Date.now() - mandouEm.current < 700) return;
                  setErro(null);
                  void g.iniciar();
                }}
                disabled={sugerindo}
                aria-label="Gravar áudio"
                title="Gravar áudio"
                className={`${redondo} bg-[var(--wa-verde)] text-[var(--wa-verde-texto)]`}
              >
                <Mic className="h-[19px] w-[19px]" />
              </button>
            ) : (
              // Tocar em Enviar não tira o cursor da caixa: no celular, o teclado continua aberto.
              <button type="submit" disabled={vazio} onMouseDown={(e) => e.preventDefault()} aria-label={nomeEnviar} title={nomeEnviar} className={`${redondo} bg-[var(--wa-verde)] text-[var(--wa-verde-texto)]`}>
                <SendHorizontal className="h-[18px] w-[18px]" />
              </button>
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
