"use client";

import { useId, useState, type ReactNode } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type Opcao<V extends string = string> = { valor: V; rotulo: ReactNode; dica?: ReactNode; desligada?: boolean; titulo?: string };

/**
 * O valor de um controle que não é campo do navegador (lista, caixinha, botões de escolha).
 * Acompanha o que vem do servidor.
 * Quem manda o valor no envio é um campo escondido ao lado.
 */
function useValor<T>(padrao: T, controlado: T | undefined) {
  const [valor, setValor] = useState(padrao);
  const chave = JSON.stringify(padrao);
  const [antes, setAntes] = useState(chave);
  if (antes !== chave) {
    setAntes(chave);
    setValor(padrao);
  }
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
  const [atual, setAtual] = useValor<V>(padrao ?? opcoes[0]!.valor, valor);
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
        <SelectTrigger size={size} className={className} {...ligacao}>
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

/** Duas a cinco opções à vista: uma fica marcada. */
export function Opcoes<V extends string>({
  opcoes,
  name,
  valor,
  padrao,
  aoMudar,
  desligada,
  className,
  ...ligacao
}: Ligacao & { className?: string; opcoes: Opcao<V>[]; name?: string; valor?: V; padrao?: V; aoMudar?: (v: V) => void; desligada?: boolean }) {
  const [atual, setAtual] = useValor<V>(padrao ?? opcoes[0]!.valor, valor);
  return (
    <>
      {name && <input type="hidden" name={name} value={atual} disabled={desligada} />}
      <ToggleGroup
        variant="segment"
        size="sm"
        spacing={0.5}
        disabled={desligada}
        value={[atual]}
        onValueChange={(v) => {
          // Clicar na que já está marcada não desmarca: sempre vale uma.
          const novo = v[0] as V | undefined;
          if (novo === undefined) return;
          setAtual(novo);
          aoMudar?.(novo);
        }}
        className={cn("max-w-full", className)}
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
  className,
  ...ligacao
}: Ligacao & { className?: string; opcoes: Opcao<V>[]; name?: string; valor?: V[]; padrao?: V[]; aoMudar?: (v: V[]) => void; desligada?: boolean }) {
  const [atual, setAtual] = useValor<V[]>(padrao ?? [], valor);
  return (
    <>
      {name && atual.map((v) => <input key={v} type="hidden" name={name} value={v} disabled={desligada} />)}
      <ToggleGroup
        multiple
        variant="outline"
        size="sm"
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
  className,
  ...ligacao
}: Ligacao & { opcoes: Opcao<V>[]; name?: string; valor?: V; padrao?: V; aoMudar?: (v: V) => void; className?: string }) {
  const id = useId();
  const [atual, setAtual] = useValor<V>(padrao ?? opcoes[0]!.valor, valor);
  return (
    <>
      {name && <input type="hidden" name={name} value={atual} />}
      <RadioGroup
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
  className,
}: {
  name?: string;
  value?: string;
  marcada?: boolean;
  padrao?: boolean;
  aoMudar?: (v: boolean) => void;
  desligada?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const [atual, setAtual] = useValor(padrao, marcada);
  return (
    <Field orientation="horizontal" data-disabled={desligada || undefined} className={className}>
      {name && atual && !desligada && <input type="hidden" name={name} value={value} />}
      <Checkbox
        id={id}
        checked={atual}
        disabled={desligada}
        onCheckedChange={(v) => {
          setAtual(v);
          aoMudar?.(v);
        }}
      />
      <FieldLabel htmlFor={id} className="font-normal">
        {children}
      </FieldLabel>
    </Field>
  );
}
