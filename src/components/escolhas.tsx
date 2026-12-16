"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type Opcao<V extends string = string> = { valor: V; rotulo: ReactNode; dica?: ReactNode; desligada?: boolean; titulo?: string };

/**
 * O valor de um controle que não é campo do navegador (lista, caixinha, botões de escolha).
 * Acompanha o que vem do servidor e, no formulário que limpa ao salvar, volta para o começo.
 * Quem manda o valor no envio é um campo escondido ao lado.
 */
function useValor<T>(padrao: T, controlado: T | undefined, perto: RefObject<HTMLElement | null>) {
  const [valor, setValor] = useState(padrao);
  const chave = JSON.stringify(padrao);
  const [antes, setAntes] = useState(chave);
  if (antes !== chave) {
    setAntes(chave);
    setValor(padrao);
  }
  const inicio = useRef(padrao);
  useEffect(() => {
    inicio.current = padrao;
  });
  useEffect(() => {
    const form = perto.current?.closest("form");
    if (!form) return;
    const limpar = (e: Event) => queueMicrotask(() => !e.defaultPrevented && "limpa" in form.dataset && setValor(inicio.current));
    form.addEventListener("reset", limpar);
    return () => form.removeEventListener("reset", limpar);
  }, [perto]);
  return [controlado ?? valor, setValor] as const;
}

type Ligacao = { id?: string; "aria-label"?: string; "aria-labelledby"?: string; "aria-describedby"?: string; "aria-invalid"?: boolean };

// A lista do Base UI trata texto vazio como "nada escolhido": aqui ele também é uma opção.
const VAZIO = "__vazio";

/** Lista suspensa: uma entre várias opções. */
export function Escolha<V extends string>({
  opcoes,
  name,
  valor,
  padrao,
  aoMudar,
  desligada,
  size,
  className = "w-full",
  ...ligacao
}: Ligacao & { opcoes: Opcao<V>[]; name?: string; valor?: V; padrao?: V; aoMudar?: (v: V) => void; desligada?: boolean; size?: "sm" | "default"; className?: string }) {
  const perto = useRef<HTMLButtonElement>(null);
  const [atual, setAtual] = useValor<V>(padrao ?? opcoes[0]!.valor, valor, perto);
  return (
    <>
      {name && <input type="hidden" name={name} value={atual} disabled={desligada} />}
      <Select
        items={opcoes.map((o) => ({ value: o.valor || VAZIO, label: o.rotulo }))}
        value={atual || VAZIO}
        disabled={desligada}
        onValueChange={(v) => {
          const novo = (v === VAZIO ? "" : v) as V;
          setAtual(novo);
          aoMudar?.(novo);
        }}
      >
        <SelectTrigger ref={perto} size={size} className={className} {...ligacao}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} align="start">
          <SelectGroup>
            {opcoes.map((o) => (
              <SelectItem key={o.valor} value={o.valor || VAZIO} disabled={o.desligada}>
                {o.rotulo}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </>
  );
}

type VisualGrupo = Pick<ComponentProps<typeof ToggleGroup>, "variant" | "size" | "className">;

/** Duas a cinco opções à vista: uma fica marcada. */
export function Opcoes<V extends string>({
  opcoes,
  name,
  valor,
  padrao,
  aoMudar,
  desligada,
  variant = "segment",
  size = "sm",
  className,
  ...ligacao
}: Ligacao & VisualGrupo & { opcoes: Opcao<V>[]; name?: string; valor?: V; padrao?: V; aoMudar?: (v: V) => void; desligada?: boolean }) {
  const perto = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useValor<V>(padrao ?? opcoes[0]!.valor, valor, perto);
  return (
    <>
      {name && <input type="hidden" name={name} value={atual} disabled={desligada} />}
      <ToggleGroup
        ref={perto}
        variant={variant}
        size={size}
        spacing={variant === "segment" ? 0.5 : 1.5}
        disabled={desligada}
        value={[atual]}
        onValueChange={(v) => {
          // Clicar na que já está marcada não desmarca: sempre vale uma.
          const novo = v[0] as V | undefined;
          if (novo === undefined) return;
          setAtual(novo);
          aoMudar?.(novo);
        }}
        className={cn("max-w-full", variant === "outline" && "flex-wrap", className)}
        {...ligacao}
      >
        {opcoes.map((o) => (
          <ToggleGroupItem key={o.valor} value={o.valor} disabled={o.desligada} title={o.titulo}>
            {o.rotulo}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </>
  );
}

/** Marcar várias de uma lista curta (dias da semana, palavras sugeridas). */
export function Varias<V extends string>({
  opcoes,
  name,
  valor,
  padrao,
  aoMudar,
  desligada,
  variant = "outline",
  size = "sm",
  className,
  ...ligacao
}: Ligacao & VisualGrupo & { opcoes: Opcao<V>[]; name?: string; valor?: V[]; padrao?: V[]; aoMudar?: (v: V[]) => void; desligada?: boolean }) {
  const perto = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useValor<V[]>(padrao ?? [], valor, perto);
  return (
    <>
      {name && atual.map((v) => <input key={v} type="hidden" name={name} value={v} disabled={desligada} />)}
      <ToggleGroup
        ref={perto}
        multiple
        variant={variant}
        size={size}
        spacing={1.5}
        disabled={desligada}
        value={atual}
        onValueChange={(v) => {
          setAtual(v as V[]);
          aoMudar?.(v as V[]);
        }}
        className={cn("max-w-full flex-wrap", className)}
        {...ligacao}
      >
        {opcoes.map((o) => (
          <ToggleGroupItem key={o.valor} value={o.valor} disabled={o.desligada} title={o.titulo}>
            {o.rotulo}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </>
  );
}

/** Uma entre poucas opções que precisam de explicação: cada uma numa linha, clicável inteira. */
export function Alternativas<V extends string>({
  opcoes,
  name,
  valor,
  padrao,
  aoMudar,
  desligada,
  className,
  ...ligacao
}: Ligacao & { opcoes: Opcao<V>[]; name?: string; valor?: V; padrao?: V; aoMudar?: (v: V) => void; desligada?: boolean; className?: string }) {
  const perto = useRef<HTMLDivElement>(null);
  const id = useId();
  const [atual, setAtual] = useValor<V>(padrao ?? opcoes[0]!.valor, valor, perto);
  return (
    <>
      {name && <input type="hidden" name={name} value={atual} disabled={desligada} />}
      <RadioGroup
        ref={perto}
        disabled={desligada}
        value={atual}
        onValueChange={(v) => {
          setAtual(v as V);
          aoMudar?.(v as V);
        }}
        className={className}
        {...ligacao}
      >
        {opcoes.map((o) => (
          <Field key={o.valor} orientation="horizontal" data-disabled={o.desligada || undefined}>
            <RadioGroupItem value={o.valor} id={`${id}-${o.valor}`} disabled={o.desligada} aria-describedby={o.dica ? `${id}-${o.valor}-apoio` : undefined} />
            <FieldContent>
              <FieldLabel htmlFor={`${id}-${o.valor}`}>{o.rotulo}</FieldLabel>
              {o.dica && <FieldDescription id={`${id}-${o.valor}-apoio`}>{o.dica}</FieldDescription>}
            </FieldContent>
          </Field>
        ))}
      </RadioGroup>
    </>
  );
}

/** Caixinha de marcar com o nome ao lado. No formulário, manda `name`=`value` só quando marcada. */
export function Caixinha({
  name,
  value = "1",
  marcada,
  padrao = false,
  aoMudar,
  desligada,
  children,
  dica,
  className,
}: {
  name?: string;
  value?: string;
  marcada?: boolean;
  padrao?: boolean;
  aoMudar?: (v: boolean) => void;
  desligada?: boolean;
  children: ReactNode;
  dica?: ReactNode;
  className?: string;
}) {
  const perto = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [atual, setAtual] = useValor(padrao, marcada, perto);
  const caixa = (
    <Checkbox
      ref={perto}
      id={id}
      checked={atual}
      disabled={desligada}
      aria-describedby={dica ? `${id}-apoio` : undefined}
      onCheckedChange={(v) => {
        setAtual(v);
        aoMudar?.(v);
      }}
    />
  );
  return (
    <Field orientation="horizontal" data-disabled={desligada || undefined} className={className}>
      {name && atual && !desligada && <input type="hidden" name={name} value={value} />}
      {caixa}
      {dica ? (
        <FieldContent>
          <FieldLabel htmlFor={id}>{children}</FieldLabel>
          <FieldDescription id={`${id}-apoio`}>{dica}</FieldDescription>
        </FieldContent>
      ) : (
        <FieldLabel htmlFor={id} className="font-normal">
          {children}
        </FieldLabel>
      )}
    </Field>
  );
}
