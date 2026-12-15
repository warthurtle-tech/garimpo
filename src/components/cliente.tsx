"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { createContext, useActionState, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal, useFormStatus } from "react-dom";

/** Gaveta/expansível em volta: o formulário fecha ela quando salva. */
export const Fechavel = createContext<(() => void) | null>(null);

export type Resultado = { ok: boolean; mensagem?: string; ir?: string; dados?: Record<string, unknown> } | null;

/** Dois textos no mesmo lugar: o botão nasce com a largura do maior e não muda de tamanho na troca. */
export function DoisTextos({ um, outro, trocado }: { um: ReactNode; outro: ReactNode; trocado: boolean }) {
  const classe = "col-start-1 row-start-1 inline-flex items-center justify-center gap-2";
  return (
    <span className="inline-grid">
      <span className={`${classe} ${trocado ? "invisible" : ""}`}>{um}</span>
      <span className={`${classe} ${trocado ? "" : "invisible"}`} aria-hidden={!trocado}>
        {outro}
      </span>
    </span>
  );
}

/** Texto que pode vir enorme: mostra o começo e abre o resto no mesmo lugar. */
export function TextoLongo({ texto, className = "" }: { texto: string; className?: string }) {
  const [tudo, setTudo] = useState(false);
  const longo = texto.length > 400 || texto.split("\n").length > 8;
  return (
    <div className={className}>
      <p className={`max-w-[62ch] whitespace-pre-line [overflow-wrap:anywhere] ${longo && !tudo ? "line-clamp-6" : ""}`}>{texto}</p>
      {longo && (
        <button type="button" className="link mt-1 min-h-8 text-[13px] pointer-coarse:min-h-11" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>
          {tudo ? "Mostrar menos" : "Mostrar tudo"}
        </button>
      )}
    </div>
  );
}

/**
 * Abre um <dialog> por cima de tudo. A barra de rolagem some enquanto ele está
 * aberto; o espaço dela fica guardado para a tela de trás não andar.
 */
export function abrirModal(d: HTMLDialogElement | null) {
  if (!d || d.open) return;
  if (!document.querySelector("dialog:modal")) {
    const raiz = document.documentElement;
    raiz.style.setProperty("--barra", `${window.innerWidth - raiz.clientWidth}px`);
  }
  d.showModal();
}

/** Campo de senha com "Mostrar": no celular, errar sem ver é o que mais atrapalha para entrar. */
export function CampoSenha({ rotulo, dica, ...campo }: { rotulo: string; dica?: string } & Omit<ComponentProps<"input">, "type" | "className" | "id">) {
  const id = useId();
  const [ver, setVer] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium">
        {rotulo}
      </label>
      <div className="relative">
        <input {...campo} id={id} type={ver ? "text" : "password"} aria-describedby={dica ? `${id}-dica` : undefined} autoCapitalize="none" spellCheck={false} className="campo pr-[88px]" />
        <button type="button" className="btn btn-fantasma btn-sm absolute right-1 top-1/2 -translate-y-1/2 text-tinta-3" aria-controls={id} onClick={() => setVer((v) => !v)}>
          {ver ? "Ocultar" : "Mostrar"}
          <span className="sr-only"> {rotulo.toLowerCase()}</span>
        </button>
      </div>
      {dica && (
        <p id={`${id}-dica`} className="mt-1.5 text-[13px] text-tinta-3">
          {dica}
        </p>
      )}
    </div>
  );
}

/** Botão de envio que mostra "aguarde" enquanto a ação roda. */
export function Enviar({ children, className = "btn btn-acao", pendente = "Aguarde…", name, value, form }: { children: ReactNode; className?: string; pendente?: string; name?: string; value?: string; /** Formulário de outro lugar da página. */ form?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value} form={form} aria-busy={pending}>
      <DoisTextos um={children} outro={pendente} trocado={pending} />
    </button>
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
      return { ok: false, mensagem: "Sem resposta do servidor. Tente de novo." } as R;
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
 * Formulário ligado a uma server action que devolve { ok, mensagem, ir }.
 * Mostra a mensagem embaixo e navega quando a ação manda.
 */
export function Form({
  acao,
  children,
  className = "",
  limparAoSalvar = false,
  fecharAoSalvar = false,
  depois,
}: {
  fecharAoSalvar?: boolean;
  acao: (antes: Resultado, f: FormData) => Promise<Resultado>;
  children: ReactNode;
  className?: string;
  limparAoSalvar?: boolean;
  depois?: (r: Resultado) => void;
}) {
  const { ref, estado, despachar } = useFormulario(acao);
  const router = useRouter();
  const fechar = useContext(Fechavel);
  useEffect(() => {
    if (!estado) return;
    if (estado.ok && limparAoSalvar) ref.current?.reset();
    if (estado.ok && fecharAoSalvar && fechar) fechar();
    if (estado.ir) router.push(estado.ir);
    else if (estado.ok) router.refresh();
    depois?.(estado);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);
  return (
    <form ref={ref} action={despachar} className={className}>
      {children}
      {estado?.mensagem && (
        <p role={estado.ok ? "status" : "alert"} className={`mt-3 text-[14px] [overflow-wrap:anywhere] ${estado.ok ? "text-ok" : "text-erro"}`}>
          {estado.mensagem}
        </p>
      )}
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
    (perto.closest("dialog") ?? document.body).append(campo);
    campo.select();
    const deu = document.execCommand("copy");
    campo.remove();
    perto.focus({ preventScroll: true });
    return deu;
  }
}

export function Copiar({ texto, rotulo = "Copiar", className = "btn btn-linha btn-sm" }: { texto: string; rotulo?: string; className?: string }) {
  const [feito, setFeito] = useState<string | null>(null);
  useEffect(() => {
    if (!feito) return;
    const t = setTimeout(() => setFeito(null), 1600);
    return () => clearTimeout(t);
  }, [feito]);
  return (
    <button
      type="button"
      className={className}
      onClick={async (e) => setFeito((await copiar(texto, e.currentTarget)) ? "Copiado" : "Não copiou")}
    >
      <DoisTextos um={rotulo} outro={feito ?? "Copiado"} trocado={!!feito} />
      <span className="sr-only" role="status">
        {feito}
      </span>
    </button>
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

/**
 * Pergunta antes de enviar o formulário em volta. `titulo` diz o que vai
 * acontecer e com quem; `aviso`, o que não tem volta; `sim`, o botão que faz.
 * A pergunta fica fora do formulário (no fim da página): funciona de dentro de
 * um menu de ações, que fecha na hora do clique.
 */
export function Confirmar({
  children,
  titulo,
  aviso,
  sim,
  className = "btn btn-perigo btn-sm",
  perigo = true,
}: {
  children: ReactNode;
  titulo: string;
  aviso?: ReactNode;
  sim: string;
  className?: string;
  perigo?: boolean;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  const enviou = useRef(false);
  const { pending } = useFormStatus();
  const id = useId();
  // O formulário que o "sim" envia. Vazio até a primeira pergunta.
  const [alvo, setAlvo] = useState("");
  const [aberta, setAberta] = useState(false);
  useEffect(() => {
    if (aberta) abrirModal(janela.current);
  }, [aberta]);
  useEffect(() => {
    if (pending) enviou.current = true;
    else if (enviou.current) {
      enviou.current = false;
      janela.current?.close();
    }
  }, [pending]);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={pending}
        aria-haspopup="dialog"
        onClick={(e) => {
          const b = e.currentTarget;
          if (b.form && !b.form.id) b.form.id = `${id}-f`;
          setAlvo(b.form?.id ?? "");
          // Fecha o menu antes: ao responder, o foco volta para o botão que abriu o menu.
          b.closest<HTMLElement>("[popover]")?.hidePopover();
          setAberta(true);
        }}
      >
        {children}
      </button>
      {alvo &&
        createPortal(
          <dialog ref={janela} className="dialogo" aria-labelledby={id} onClose={() => setAberta(false)} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
            <div className="p-5 text-left">
              <h2 id={id} className="text-[17px] leading-snug [overflow-wrap:anywhere]">
                {titulo}
              </h2>
              {aviso && <p className="mt-1.5 text-[14px] text-tinta-2">{aviso}</p>}
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button type="button" className="btn btn-linha" onClick={() => janela.current?.close()}>
                  Voltar
                </button>
                <Enviar form={alvo} className={`btn ${perigo ? "btn-apagar" : "btn-acao"}`}>
                  {sim}
                </Enviar>
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
