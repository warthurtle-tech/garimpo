"use client";

import { ArrowDownIcon, AudioLinesIcon, HeadphonesIcon, Link2Icon, MicIcon, PlusIcon, SendHorizontalIcon, SparklesIcon, Trash2Icon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode, type SyntheticEvent } from "react";

import { enviarGravacao, iaEscreveEManda, ouvirPrevia, sugerirComIa } from "@/acoes/conversas";
import { chegaram, lerCaixa, mandar, mudarCaixa, useCaixa, type Falha, type Modo } from "@/components/caixa-mensagem";
import { DoisTextos, Esperando, type Resultado } from "@/components/cliente";
import { mmss, Ondas, useGravador } from "@/components/gravador";
import { MenuAcoes } from "@/components/menu-acoes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerScrollable,
} from "@/components/ui/message-scroller";
import { Mensagens, type Item } from "@/components/whatsapp";
import { useCrescer } from "@/components/whatsapp-cliente";
import { cn } from "@/lib/utils";

/** A menos disto do fim, você está "no fim": a conversa acompanha o que chega. */
const PERTO_DO_FIM = 40;

/**
 * Onde as mensagens ficam. Abre na última e acompanha as novas. Se você subiu para ler o
 * que é antigo, não puxa a tela: avisa que chegou mensagem e espera o toque.
 */
export function AreaMensagens({ ultima, children }: { /** A última linha da conversa: quando muda, chegou coisa nova. */ ultima: string; children: ReactNode }) {
  return (
    <MessageScrollerProvider autoScroll scrollEdgeThreshold={PERTO_DO_FIM}>
      <MessageScroller className="flex-1 bg-(--wa-fundo)">
        <Janela>{children}</Janela>
        <IrParaFim ultima={ultima} />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

function Janela({ children }: { children: ReactNode }) {
  const { scrollToEnd } = useMessageScroller();
  // Já no fim e ainda empurrando para baixo: a peça entende isso como "quero ler com calma" e
  // para de acompanhar. Aqui ela volta a acompanhar.
  const seguir = ({ currentTarget: a }: SyntheticEvent<HTMLElement>) => {
    if (a.scrollHeight - a.scrollTop - a.clientHeight < PERTO_DO_FIM) scrollToEnd();
  };
  return (
    <MessageScrollerViewport aria-label="Mensagens" onWheel={(e) => e.deltaY > 0 && seguir(e)} onTouchEnd={seguir} onKeyUp={seguir} className="scrollbar-thumb-(--wa-borda) focus-visible:-outline-offset-2">
      <MessageScrollerContent className="mx-auto w-full max-w-[820px] justify-end gap-0 px-3 py-4 sm:px-6">{children}</MessageScrollerContent>
    </MessageScrollerViewport>
  );
}

function IrParaFim({ ultima }: { ultima: string }) {
  const { end: longe } = useMessageScrollerScrollable();
  const [vista, setVista] = useState(ultima);
  if (!longe && vista !== ultima) setVista(ultima);
  const nova = longe && vista !== ultima;
  return (
    <MessageScrollerButton behavior="auto" variant={nova ? "default" : "outline"} size={nova ? "sm" : "icon-sm"} className={cn("rounded-full", nova && "border-transparent bg-primary text-primary-foreground hover:bg-primary/80 hover:text-primary-foreground")}>
      <ArrowDownIcon data-icon={nova ? "inline-start" : undefined} />
      {nova ? "Mensagem nova" : <span className="sr-only">Ir para o fim da conversa</span>}
    </MessageScrollerButton>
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
  const { scrollToEnd } = useMessageScroller();
  const vista = useRef(0);
  const saindo = useCaixa(conversa).saindo.filter((x) => !x.registro || !registros.includes(x.registro));
  const ultima = saindo.at(-1)?.id ?? 0;
  useEffect(() => chegaram(conversa, registros), [conversa, registros]);
  // Mandou: a conversa desce até ela, mesmo se você estava lendo o começo.
  useLayoutEffect(() => {
    if (ultima > vista.current) scrollToEnd();
    vista.current = Math.max(vista.current, ultima);
  }, [ultima, scrollToEnd]);
  return <Mensagens antes={antes} itens={saindo.map((x) => ({ id: String(x.id), nossa: true, texto: x.texto, em: x.em, autor, midia: x.audio ? "audio" : null, midiaUrl: x.audio, saindo: !x.registro }))} />;
}

/** Verde do WhatsApp, só no botão que manda. */
const VERDE = "rounded-full bg-(--wa-verde) text-(--wa-verde-texto) hover:bg-(--wa-verde)/85 hover:text-(--wa-verde-texto) dark:hover:bg-(--wa-verde)/85";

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
  useCrescer(area, `${texto}${g.gravando}`);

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

  return (
    <div className="shrink-0 border-t bg-card px-3 pt-3 pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))] sm:px-4">
      <div className="mx-auto flex max-w-[820px] flex-col gap-2">
        {falha && (
          <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
            <AlertDescription className="min-w-0 flex-1 basis-60 wrap-anywhere">{falha.texto}</AlertDescription>
            {falha.listaNegra && !vazio && (
              <Button variant="destructive" size="sm" onClick={() => (enviar(true), focar())}>
                Enviar mesmo assim
              </Button>
            )}
            {falha.repetir && (
              <Button variant="outline" size="sm" onClick={falha.repetir}>
                Tentar de novo
              </Button>
            )}
          </Alert>
        )}
        {modo === "ia" && <AvisoModo texto="Diga o que falar. A IA escreve no tom da conversa e já manda." aoFechar={() => setModo("escrever")} />}
        {comoVoz && (
          <AvisoModo texto="Vai como áudio, na voz ligada em Conexões." aoFechar={() => (setComoVoz(false), setOuvir(null))}>
            {modo === "escrever" && (
              <Button
                variant="outline"
                size="sm"
                disabled={vazio || gerando}
                onClick={() =>
                  gerarVoz(async () => {
                    const o = await ouvirPrevia(texto).catch(() => null);
                    if (o?.ok && typeof o.dados?.url === "string") setOuvir(o.dados.url);
                    else setErro(o?.mensagem ?? "Não deu para gerar a voz. Tente de novo.");
                  })
                }
              >
                <HeadphonesIcon data-icon="inline-start" />
                <DoisTextos um="Ouvir antes" outro={<Esperando />} trocado={gerando} />
              </Button>
            )}
          </AvisoModo>
        )}
        {ouvir && <audio src={ouvir} controls autoPlay className="h-10 w-full" />}

        {g.gravando ? (
          <InputGroup className="h-11 rounded-3xl pointer-coarse:h-12">
            <InputGroupAddon align="inline-start">
              <InputGroupButton size="icon-sm" onClick={g.cancelar} aria-label="Descartar gravação" title="Descartar gravação" className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive">
                <Trash2Icon />
              </InputGroupButton>
            </InputGroupAddon>
            <div className="flex min-w-0 flex-1 items-center gap-3 pl-2">
              <span className="size-2 shrink-0 rounded-full bg-destructive" aria-hidden />
              <span className="w-10 shrink-0 tabular-nums">{mmss(g.segundos)}</span>
              <Ondas nivel={g.nivel} />
            </div>
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-sm" onClick={mandarGravacao} aria-label="Enviar áudio" title="Enviar áudio" className={VERDE}>
                <SendHorizontalIcon />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        ) : (
          <form onSubmit={(e) => (e.preventDefault(), enviar())}>
            <InputGroup className="items-end rounded-3xl">
              {(podeIa || temVoz || previa) && (
                <InputGroupAddon align="inline-start">
                  <MenuAcoes
                    nome="Mais opções de envio"
                    variant="ghost"
                    align="start"
                    className="size-7 rounded-full p-0 pointer-coarse:size-9"
                    focarDepois={area}
                    itens={[
                      podeIa && modo !== "ia" && { rotulo: "Pedir para a IA escrever e mandar", icone: <SparklesIcon />, aoEscolher: () => (setModo("ia"), setErro(null)) },
                      temVoz && !comoVoz && { rotulo: "Mandar o texto como áudio", icone: <AudioLinesIcon />, aoEscolher: () => setComoVoz(true) },
                      !!previa && {
                        rotulo: "Colocar o link da prévia",
                        icone: <Link2Icon />,
                        aoEscolher: () => (escrever(texto.trim() ? `${texto.trim()} ${previa}` : `Fiz uma prévia para vocês: ${previa}`), setModo("escrever")),
                      },
                    ]}
                  >
                    <PlusIcon />
                  </MenuAcoes>
                </InputGroupAddon>
              )}
              <InputGroupTextarea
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
                className="max-h-40 min-h-10 py-2.5 not-first:pl-1 first:pl-4 pointer-coarse:min-h-12 pointer-coarse:py-3"
              />
              <InputGroupAddon align="inline-end">
                {podeIa && vazio && modo === "escrever" && (
                  <InputGroupButton size="sm" onClick={sugerir} disabled={sugerindo} title="A IA escreve aqui e você confere antes de enviar" className="rounded-full">
                    <DoisTextos
                      um={
                        <>
                          <SparklesIcon /> Sugerir
                        </>
                      }
                      outro={<Esperando />}
                      trocado={sugerindo}
                    />
                  </InputGroupButton>
                )}
                {vazio && modo === "escrever" ? (
                  <InputGroupButton
                    size="icon-sm"
                    onClick={() => {
                      // O microfone entra no lugar do Enviar: um segundo toque apressado não começa a gravar.
                      if (Date.now() - mandouEm.current < 700) return;
                      setErro(null);
                      void g.iniciar();
                    }}
                    disabled={sugerindo}
                    aria-label="Gravar áudio"
                    title="Gravar áudio"
                    className={VERDE}
                  >
                    <MicIcon />
                  </InputGroupButton>
                ) : (
                  // Tocar em Enviar não tira o cursor da caixa: no celular, o teclado continua aberto.
                  <InputGroupButton type="submit" size="icon-sm" disabled={vazio} onMouseDown={(e) => e.preventDefault()} aria-label={nomeEnviar} title={nomeEnviar} className={VERDE}>
                    <SendHorizontalIcon />
                  </InputGroupButton>
                )}
              </InputGroupAddon>
            </InputGroup>
          </form>
        )}
      </div>
    </div>
  );
}

/** Diz em que modo a caixa está e deixa voltar. */
function AvisoModo({ texto, aoFechar, children }: { texto: string; aoFechar: () => void; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 pl-1 text-foreground/80">
      <span className="min-w-0 flex-1">{texto}</span>
      {children}
      <Button variant="ghost" size="icon-sm" onClick={aoFechar} aria-label="Cancelar" title="Cancelar">
        <XIcon />
      </Button>
    </div>
  );
}
