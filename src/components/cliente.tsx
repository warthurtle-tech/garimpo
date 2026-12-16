"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { createContext, useActionState, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/** Gaveta/expansível em volta: o formulário fecha ela quando salva. */
export const Fechavel = createContext<(() => void) | null>(null);

export type Resultado = { ok: boolean; mensagem?: string; ir?: string; dados?: Record<string, unknown> } | null;

export const SEM_RESPOSTA = "Sem resposta do servidor. Tente de novo.";

/** Dois textos no mesmo lugar: o botão nasce com a largura do maior e não muda de tamanho na troca. */
export function DoisTextos({ um, outro, trocado }: { um: ReactNode; outro: ReactNode; trocado: boolean }) {
  const classe = "col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5";
  return (
    <span className="inline-grid">
      <span className={cn(classe, trocado && "invisible")}>{um}</span>
      <span className={cn(classe, !trocado && "invisible")} aria-hidden={!trocado}>
        {outro}
      </span>
    </span>
  );
}

/** O que o botão mostra enquanto espera: só a rodinha ou, quando demora, o que está acontecendo. */
export function Esperando({ texto }: { texto?: string }) {
  return (
    <>
      <Spinner aria-hidden role="presentation" />
      {texto ?? <span className="sr-only">Aguarde…</span>}
    </>
  );
}

/** Texto que pode vir enorme: mostra o começo e abre o resto no mesmo lugar. */
export function TextoLongo({ texto, className }: { texto: string; className?: string }) {
  const [tudo, setTudo] = useState(false);
  const longo = texto.length > 400 || texto.split("\n").length > 8;
  return (
    <div className={cn("flex flex-col items-start", className)}>
      <p className={cn("max-w-[62ch] whitespace-pre-line wrap-anywhere", longo && !tudo && "line-clamp-6")}>{texto}</p>
      {longo && (
        <Button variant="link" size="sm" className="px-0" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>
          {tudo ? "Mostrar menos" : "Mostrar tudo"}
        </Button>
      )}
    </div>
  );
}

/** Campo de senha com "Mostrar": no celular, errar sem ver é o que mais atrapalha para entrar. */
export function CampoSenha({ rotulo, dica, ...campo }: { rotulo: string; dica?: string } & Omit<ComponentProps<"input">, "type" | "className" | "id">) {
  const id = useId();
  const [ver, setVer] = useState(false);
  return (
    <Field>
      <FieldLabel htmlFor={id}>{rotulo}</FieldLabel>
      <InputGroup>
        <InputGroupInput {...campo} id={id} type={ver ? "text" : "password"} aria-describedby={dica ? `${id}-apoio` : undefined} autoCapitalize="none" spellCheck={false} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="sm" aria-controls={id} onClick={() => setVer((v) => !v)}>
            {ver ? "Ocultar" : "Mostrar"}
            <span className="sr-only"> {rotulo.toLowerCase()}</span>
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {dica && <FieldDescription id={`${id}-apoio`}>{dica}</FieldDescription>}
    </Field>
  );
}

/** Botão de envio que espera junto com a ação. `pendente`: o que dizer quando demora. */
export function Enviar({ children, pendente, disabled, ...props }: Omit<ComponentProps<typeof Button>, "type"> & { pendente?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending} {...props}>
      <DoisTextos um={children} outro={<Esperando texto={pendente} />} trocado={pending} />
    </Button>
  );
}

/**
 * O React limpa o formulário depois de toda ação, até quando dá erro, e a pessoa teria que
 * digitar tudo de novo. Aqui ele só limpa quando deu certo. Queda de rede também vira mensagem.
 */
export function useFormulario<R extends NonNullable<Resultado>>(acao: (antes: R | null, f: FormData) => Promise<R | null>) {
  const ref = useRef<HTMLFormElement>(null);
  const certo = useRef(false);
  const [estado, despachar, indo] = useActionState(async (antes: R | null, f: FormData): Promise<R | null> => {
    certo.current = false;
    const r = await acao(antes, f).catch((e: unknown) => {
      unstable_rethrow(e);
      return { ok: false, mensagem: SEM_RESPOSTA } as R;
    });
    certo.current = !!r?.ok;
    return r;
  }, null);
  useEffect(() => {
    const el = ref.current;
    const segurar = (e: Event) => {
      if (!certo.current) e.preventDefault();
    };
    el?.addEventListener("reset", segurar);
    return () => el?.removeEventListener("reset", segurar);
  }, []);
  return { ref, estado, despachar, indo };
}

/**
 * Formulário ligado a uma server action que devolve { ok, mensagem, ir }: campos um embaixo
 * do outro, erro logo abaixo deles e "salvo" num aviso rápido no canto. `respostaAqui`
 * deixa também o que deu certo embaixo do formulário, para mensagem que precisa ser lida.
 */
export function Form({
  acao,
  children,
  className,
  limparAoSalvar = false,
  fecharAoSalvar = false,
  respostaAqui = false,
  depois,
}: {
  acao: (antes: Resultado, f: FormData) => Promise<Resultado>;
  children: ReactNode;
  className?: string;
  limparAoSalvar?: boolean;
  fecharAoSalvar?: boolean;
  respostaAqui?: boolean;
  depois?: (r: Resultado) => void;
}) {
  const { ref, estado, despachar } = useFormulario(acao);
  const router = useRouter();
  const fechar = useContext(Fechavel);
  useEffect(() => {
    if (!estado) return;
    if (estado.ok && limparAoSalvar) ref.current?.reset();
    if (estado.ok && estado.mensagem && !respostaAqui) {
      const link = estado.dados?.link;
      const aviso: string = toast.add({
        title: estado.mensagem,
        type: "success",
        // Criou um endereço para mandar a alguém: o próprio aviso já copia.
        actionProps:
          typeof link === "string"
            ? {
                children: "Copiar link",
                onClick: async (e) => {
                  const deu = await copiar(link, e.currentTarget);
                  toast.update(aviso, deu ? { title: "Link copiado.", actionProps: undefined } : { title: "Não copiou. Use Copiar link na lista.", type: "error", actionProps: undefined });
                },
              }
            : undefined,
      });
    }
    if (estado.ok && fecharAoSalvar && fechar) fechar();
    if (estado.ir) router.push(estado.ir);
    else if (estado.ok) router.refresh();
    depois?.(estado);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);
  return (
    <form ref={ref} action={despachar} data-limpa={limparAoSalvar || undefined}>
      <FieldGroup className={cn("*:data-[slot=button]:self-start", className)}>
        {children}
        {estado?.mensagem && (!estado.ok || respostaAqui) && (
          <FieldError role={estado.ok ? "status" : "alert"} className={cn("wrap-anywhere", estado.ok && "text-success")}>
            {estado.mensagem}
          </FieldError>
        )}
      </FieldGroup>
    </form>
  );
}

/**
 * Sem cadeado no endereço (http na rede de casa), o navegador não deixa usar a
 * área de transferência: aí vale o jeito antigo, com um campo escondido.
 */
async function copiar(texto: string, perto: HTMLElement) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const campo = document.createElement("textarea");
    campo.value = texto;
    campo.readOnly = true;
    campo.style.cssText = "position:fixed;top:0;opacity:0";
    // Com uma janela aberta, o resto da página não recebe foco.
    (perto.closest("[role=dialog],[role=alertdialog]") ?? document.body).append(campo);
    campo.select();
    const deu = document.execCommand("copy");
    campo.remove();
    perto.focus({ preventScroll: true });
    return deu;
  }
}

export function Copiar({ texto, rotulo = "Copiar", variant = "outline", size = "sm", ...props }: Omit<ComponentProps<typeof Button>, "children" | "onClick"> & { texto: string; rotulo?: string }) {
  const [feito, setFeito] = useState<string | null>(null);
  useEffect(() => {
    if (!feito) return;
    const t = setTimeout(() => setFeito(null), 1600);
    return () => clearTimeout(t);
  }, [feito]);
  return (
    <Button variant={variant} size={size} onClick={async (e) => setFeito((await copiar(texto, e.currentTarget)) ? "Copiado" : "Não copiou")} {...props}>
      <DoisTextos um={rotulo} outro={feito ?? "Copiado"} trocado={!!feito} />
      <span className="sr-only" role="status">
        {feito}
      </span>
    </Button>
  );
}

/** Um endereço ou uma chave para levar a outro lugar: só leitura, com o botão de copiar junto. */
export function CampoCopiar({ rotulo, dica, texto, className }: { rotulo: ReactNode; dica?: ReactNode; texto: string; className?: string }) {
  const id = useId();
  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{rotulo}</FieldLabel>
      <InputGroup>
        <InputGroupInput id={id} value={texto} readOnly onFocus={(e) => e.currentTarget.select()} aria-describedby={dica ? `${id}-apoio` : undefined} className="text-ellipsis tabular-nums" />
        <InputGroupAddon align="inline-end">
          <Copiar texto={texto} variant="ghost" />
        </InputGroupAddon>
      </InputGroup>
      {dica && <FieldDescription id={`${id}-apoio`}>{dica}</FieldDescription>}
    </Field>
  );
}

/** Recarrega a página a cada N segundos enquanto estiver visível (QR, conversas). */
export function Atualizar({ segundos = 5 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, segundos * 1000);
    return () => clearInterval(t);
  }, [router, segundos]);
  return null;
}

/**
 * Pergunta se algo mudou desde que a tela foi feita (`marca`) e só então refaz.
 * A pergunta é minúscula: dá para ser frequente sem gastar a internet do celular.
 */
export function AoMudar({ url, marca, segundos = 4 }: { url: string; marca: string; segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    let vez = 0;
    let espera: ReturnType<typeof setTimeout>;
    const marcar = () => {
      clearTimeout(espera);
      espera = setTimeout(ver, segundos * 1000);
    };
    async function ver() {
      const minha = ++vez;
      if (document.visibilityState !== "visible") return;
      const r = (await fetch(url, { cache: "no-store" })
        .then((x) => (x.ok ? x.json() : null))
        .catch(() => null)) as { marca?: string } | null;
      if (minha !== vez) return;
      if (r?.marca && r.marca !== marca) router.refresh();
      marcar();
    }
    // Voltou para a aba (ou desbloqueou o celular): confere na hora.
    document.addEventListener("visibilitychange", ver);
    marcar();
    return () => {
      vez = -1;
      clearTimeout(espera);
      document.removeEventListener("visibilitychange", ver);
    };
  }, [router, url, marca, segundos]);
  return null;
}

export type Acao = () => void | Promise<unknown>;

export type TextoPergunta = {
  /** O que vai acontecer e com quem. */
  titulo: string;
  /** O que não tem volta. */
  aviso?: ReactNode;
  /** O botão que faz. */
  sim: string;
  perigo?: boolean;
};

/** A pergunta antes de uma ação que não tem volta. Fica aberta enquanto a ação roda e fecha quando termina. */
export function JanelaPergunta({ titulo, aviso, sim, perigo = true, acao, fechar, voltarPara }: TextoPergunta & { acao: Acao; fechar: () => void; voltarPara?: ComponentProps<typeof AlertDialogContent>["finalFocus"] }) {
  const [erro, setErro] = useState<string | null>(null);
  async function enviar() {
    setErro(null);
    try {
      const r = (await acao()) as Resultado | undefined;
      if (r && r.ok === false) return setErro(r.mensagem ?? "Não deu certo. Tente de novo.");
      fechar();
    } catch (e) {
      unstable_rethrow(e);
      setErro(SEM_RESPOSTA);
    }
  }
  return (
    <AlertDialogContent finalFocus={voltarPara}>
      <AlertDialogHeader>
        <AlertDialogTitle>{titulo}</AlertDialogTitle>
        {aviso && <AlertDialogDescription>{aviso}</AlertDialogDescription>}
      </AlertDialogHeader>
      {erro && <FieldError>{erro}</FieldError>}
      <form action={enviar}>
        <AlertDialogFooter>
          <AlertDialogCancel>Voltar</AlertDialogCancel>
          <Enviar variant={perigo ? "destructive" : "default"}>{sim}</Enviar>
        </AlertDialogFooter>
      </form>
    </AlertDialogContent>
  );
}

/** Botão que pergunta antes de fazer. */
export function Confirmar({
  children,
  acao,
  titulo,
  aviso,
  sim,
  perigo = true,
  variant = perigo ? "destructive" : "outline",
  size = "sm",
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick"> & TextoPergunta & { acao: Acao }) {
  const [aberta, setAberta] = useState(false);
  return (
    <AlertDialog open={aberta} onOpenChange={setAberta}>
      <AlertDialogTrigger render={<Button variant={variant} size={size} {...props} />}>{children}</AlertDialogTrigger>
      <JanelaPergunta titulo={titulo} aviso={aviso} sim={sim} perigo={perigo} acao={acao} fechar={() => setAberta(false)} />
    </AlertDialog>
  );
}
