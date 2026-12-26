import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { cloneElement, isValidElement, useId, type ComponentProps, type CSSProperties, type ReactElement, type ReactNode } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants, type Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/** Link com cara de botão. Continua sendo link: abre em outra aba, copia o endereço. */
export function BotaoLink({
  href,
  novaAba = false,
  variant,
  size,
  className,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & Pick<ComponentProps<typeof Button>, "variant" | "size"> & { href: string; novaAba?: boolean }) {
  const classe = cn(buttonVariants({ variant, size }), className);
  if (novaAba) return <a {...(props as ComponentProps<"a">)} href={href} target="_blank" rel="noreferrer" className={classe} />;
  return <Link {...props} href={href} className={classe} />;
}

/** Topo de toda tela: o nome dela, as ações dela e, quando ajuda, uma linha do que ela faz. */
export function Cabecalho({ titulo, sub, acoes, voltar }: { titulo: ReactNode; sub?: ReactNode; acoes?: ReactNode; voltar?: { href: string; texto: string } }) {
  return (
    <header className="mb-6">
      {voltar && (
        <BotaoLink href={voltar.href} variant="ghost" size="sm" className="mb-1 -ml-2.5 text-muted-foreground">
          <ChevronLeftIcon data-icon="inline-start" />
          {voltar.texto}
        </BotaoLink>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        {/* Sem a linha de apoio, as ações só descem quando não cabem ao lado da maior palavra do título. */}
        <div className={cn("flex min-w-0 flex-1 flex-col gap-0.5", sub ? "basis-70" : "basis-[min-content]")}>
          <h1 className="text-2xl leading-9 wrap-break-word">{titulo}</h1>
          {sub && <p className="max-w-160 text-muted-foreground">{sub}</p>}
        </div>
        {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </div>
    </header>
  );
}

/** Cartão com título. `rente`: o conteúdo (lista, tabela) vai de borda a borda. */
export function Caixa({ titulo, sub, acoes, children, className, rente = false }: { titulo?: ReactNode; sub?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string; rente?: boolean }) {
  return (
    <Card className={cn(rente && "gap-0 py-0", className)}>
      {(titulo || acoes) && (
        <CardHeader className={cn(!sub && "flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5", rente && "border-b py-3.5 [.border-b]:pb-3.5")}>
          {titulo && <CardTitle>{titulo}</CardTitle>}
          {sub && <CardDescription>{sub}</CardDescription>}
          {acoes && <CardAction className={cn("flex items-center gap-2", !sub && "max-w-full self-center")}>{acoes}</CardAction>}
        </CardHeader>
      )}
      {rente ? children : <CardContent>{children}</CardContent>}
    </Card>
  );
}

/** Uma linha embaixo da outra, com um fio entre elas. Dentro de um cartão (`Caixa rente`). */
export function Linhas({ className, ...props }: ComponentProps<typeof ItemGroup>) {
  // O ItemGroup abre espaço quando há um botão pequeno dentro: aqui as linhas ficam sempre encostadas.
  return <ItemGroup className={cn("gap-0 *:not-last:border-b has-data-[size=sm]:gap-0 has-data-[size=xs]:gap-0", className)} {...props} />;
}

/** Cartão só de linhas: ajustes, pessoas, chaves. */
export function Lista({ className, ...props }: ComponentProps<typeof ItemGroup>) {
  return (
    <Card className={cn("gap-0 py-0", className)}>
      <Linhas {...props} />
    </Card>
  );
}

/**
 * Linha de uma lista: o que é, como está agora e o controle à direita. Com `href`, a
 * linha inteira leva à tela dela. `curta`: uma linha só para cada texto, com reticências.
 */
export function Linha({ titulo, selo, texto, children, href, curta = false, className }: { titulo: ReactNode; selo?: ReactNode; texto?: ReactNode; children?: ReactNode; href?: string; curta?: boolean; className?: string }) {
  const miolo = (
    <>
      <ItemContent>
        <ItemTitle className={cn(curta && "flex-nowrap")}>
          {curta ? <span className="truncate">{titulo}</span> : titulo}
          {selo}
        </ItemTitle>
        {texto && <ItemDescription className={cn(curta && "truncate")}>{texto}</ItemDescription>}
      </ItemContent>
      {children && <ItemActions>{children}</ItemActions>}
    </>
  );
  if (href)
    return (
      <div role="listitem">
        <Item variant="row" render={<Link href={href} />} className={className}>
          {miolo}
        </Item>
      </div>
    );
  return (
    <Item variant="row" role="listitem" className={className}>
      {miolo}
    </Item>
  );
}

const COR_PONTO = { ok: "bg-success", alerta: "bg-warning", erro: "bg-destructive", neutro: "bg-muted-foreground/40" } as const;
export type TomPonto = keyof typeof COR_PONTO;

/** Bolinha de situação. Vai sempre ao lado do texto que diz a mesma coisa. */
export function Ponto({ tom = "neutro", className }: { tom?: TomPonto; className?: string }) {
  return <span className={cn("size-2 shrink-0 rounded-full", COR_PONTO[tom], className)} aria-hidden />;
}

/** Linha de uma `Lista` que conta como está agora e, quando falta algo, traz o botão que resolve. */
export function Situacao({ tom, children, acao }: { tom: TomPonto | "esperando"; children: ReactNode; acao?: ReactNode }) {
  const espera = tom === "esperando";
  return (
    <Item variant="row" role="listitem" className={cn("min-h-12 gap-3 py-2.5", espera && "text-muted-foreground")}>
      <span className="flex w-4 shrink-0 justify-center">{espera ? <Spinner aria-hidden role="presentation" /> : <Ponto tom={tom} />}</span>
      <p className="min-w-0 flex-1 wrap-anywhere">{children}</p>
      {acao && <ItemActions>{acao}</ItemActions>}
    </Item>
  );
}

/** Quantos são, ao lado do nome da lista ou do filtro. */
export function Conta({ children }: { children: ReactNode }) {
  return <span className="font-normal text-muted-foreground tabular-nums">{children}</span>;
}

/** Título de um grupo de linhas ou cartões, com uma linha de apoio quando ajuda. */
export function Secao({ titulo, sub, acoes, nivel = 2, children, className, ...props }: Omit<ComponentProps<"section">, "title"> & { titulo: ReactNode; sub?: ReactNode; acoes?: ReactNode; /** 3: dentro de outro grupo. */ nivel?: 2 | 3 }) {
  const id = useId();
  const Titulo = nivel === 3 ? "h3" : "h2";
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-3", className)} {...props}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Titulo id={id} className={cn("wrap-anywhere", nivel === 2 && "text-base")}>
            {titulo}
          </Titulo>
          {sub && <p className="max-w-160 text-muted-foreground">{sub}</p>}
        </div>
        {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </div>
      {children}
    </section>
  );
}

/** Lista ainda sem nada: por que está assim e o próximo passo. Com `dentro`, sem borda (já está num cartão). */
export function Vazio({ titulo, texto, acao, dentro = false }: { titulo: string; texto?: ReactNode; acao?: ReactNode; dentro?: boolean }) {
  return (
    <Empty className={cn(!dentro && "border")}>
      <EmptyHeader>
        <EmptyTitle>{titulo}</EmptyTitle>
        {texto && <EmptyDescription>{texto}</EmptyDescription>}
      </EmptyHeader>
      {acao && <EmptyContent>{acao}</EmptyContent>}
    </Empty>
  );
}

type Controle = { id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean };

/**
 * Nome, controle e dica (ou erro) de um campo. Com um controle só dentro, o nome
 * e a dica já ficam ligados a ele; com mais de um, `para` diz o id de quem recebe.
 */
export function Campo({ rotulo, dica, children, erro, para, className }: { rotulo: ReactNode; dica?: ReactNode; children: ReactNode; erro?: string | null; para?: string; className?: string }) {
  const gerado = useId();
  const controle = !para && isValidElement(children) ? (children as ReactElement<Controle>) : null;
  const id = para ?? controle?.props.id ?? gerado;
  const apoio = erro || dica ? `${id}-apoio` : undefined;
  return (
    <Field data-invalid={erro ? true : undefined} className={className}>
      <FieldLabel htmlFor={id}>{rotulo}</FieldLabel>
      {controle ? cloneElement(controle, { id, "aria-describedby": apoio, "aria-invalid": erro ? true : undefined }) : children}
      {erro ? <FieldError id={apoio}>{erro}</FieldError> : dica ? <FieldDescription id={apoio}>{dica}</FieldDescription> : null}
    </Field>
  );
}

const TOM = { info: "info", ok: "success", alerta: "warning", erro: "destructive" } as const;

/** Recado no meio da tela. Só o erro interrompe quem usa leitor de tela. */
export function Aviso({ tipo = "info", children, className }: { tipo?: keyof typeof TOM; children: ReactNode; className?: string }) {
  return (
    <Alert variant={TOM[tipo]} role={tipo === "erro" ? "alert" : "status"} className={className}>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

export type ItemNumero = { rotulo: string; valor: ReactNode; apoio?: ReactNode; href?: string };

/** Números de destaque num cartão só, separados por um fio. Com `href`, o número leva à tela dele. */
export function Numeros({ itens, className }: { itens: ItemNumero[]; className?: string }) {
  const colunas = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "lg:grid-cols-4" }[itens.length] ?? "lg:grid-cols-4";
  // O valor mais comprido manda no tamanho de todos: senão o maior número da faixa ficaria com a menor letra.
  const letras = Math.max(1, ...itens.map((i) => (typeof i.valor === "string" || typeof i.valor === "number" ? String(i.valor).length : 1)));
  // Valor de milhões no celular mais estreito: um por linha, para não quebrar no meio.
  const empilha = letras > 13;
  return (
    <Card className={cn("gap-0 py-0", className)} style={{ "--letras": letras } as CSSProperties}>
      <dl className={cn("grid grid-cols-2 gap-px bg-border", empilha && "max-[359px]:grid-cols-1", colunas)}>
        {itens.map((i, n) => {
          // Número ímpar no celular: o último ocupa a linha toda, sem buraco.
          const sozinho = itens.length % 2 === 1 && n === itens.length - 1;
          return (
            <div
              key={i.rotulo}
              className={cn(
                "@container relative bg-card px-4 py-3.5 sm:px-5",
                i.href && "transition-colors hover:bg-muted",
                sozinho && (empilha ? "min-[360px]:max-sm:col-span-2" : "max-sm:col-span-2"),
              )}
            >
              <dt className="text-muted-foreground">{i.rotulo}</dt>
              <dd className="mt-0.5 text-[clamp(14px,calc(100cqi/(var(--letras)*0.56)),22px)] leading-8 font-medium whitespace-nowrap tabular-nums">
                {i.href ? (
                  <Link href={i.href} aria-label={typeof i.valor === "object" ? i.rotulo : `${i.rotulo}: ${i.valor}`} className="outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                    {i.valor}
                  </Link>
                ) : (
                  i.valor
                )}
              </dd>
              {i.apoio && <dd className="text-muted-foreground">{i.apoio}</dd>}
            </div>
          );
        })}
      </dl>
    </Card>
  );
}

export type ItemBarra = { chave: string; nome: ReactNode; dica?: string; valor: ReactNode; tamanho: number };

/** Do maior para o menor, com uma barra fina embaixo de cada um: dá para comparar sem ler os números. */
export function Barras({ itens }: { itens: ItemBarra[] }) {
  const maior = Math.max(...itens.map((i) => i.tamanho), Number.MIN_VALUE);
  return (
    <ul className="flex flex-col gap-3">
      {itens.map((i) => (
        <li key={i.chave} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate" title={i.dica}>
              {i.nome}
            </span>
            <span className="shrink-0 text-muted-foreground tabular-nums">{i.valor}</span>
          </div>
          <span className="block h-1 rounded-full bg-chart-1" style={{ width: `${Math.max(1, (i.tamanho / maior) * 100)}%` }} aria-hidden />
        </li>
      ))}
    </ul>
  );
}

/** Cor só para o que pede atenção ou já deu certo; o resto do caminho é neutro. */
const TOM_ETAPA: Record<string, "info" | "success"> = { RESPONDEU: "info", FECHADO: "success", PRODUCAO: "success", ENTREGUE: "success" };

export function SeloEtapa({ etapa, nome }: { etapa: string; nome: string }) {
  return <Badge variant={TOM_ETAPA[etapa] ?? "secondary"}>{nome}</Badge>;
}

/** O mesmo fuso no servidor e no navegador: sem ele, a VPS em UTC mostra 3 horas a mais. */
const FUSO = "America/Sao_Paulo";

export function quando(d: Date | string | null | undefined) {
  if (!d) return "sem data";
  const data = typeof d === "string" ? new Date(d) : d;
  const s = (Date.now() - data.getTime()) / 1000;
  // Data que ainda vem: a hora certa, não "agora".
  if (s < -60) return dataHora(data);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `há ${Math.floor(s / 86400)} d`;
  return data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: FUSO });
}

export function dataHora(d: Date | string | null | undefined) {
  if (!d) return "sem data";
  return new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: FUSO });
}

const LIGA = /^(da|de|di|do|das|dos|e|a|o|em|na|no|para|com)$/i;

/** Primeira letra das duas primeiras palavras que contam ("Studio de Beleza Ana" vira SB). */
export function iniciais(nome: string) {
  const palavras = nome
    .split(/\s+/)
    .map((p) => p.replace(/^[^\p{L}\p{N}]+/u, ""))
    .filter((p) => p && !LIGA.test(p));
  return palavras
    .slice(0, 2)
    .map((p) => [...p][0]!.toLocaleUpperCase("pt-BR"))
    .join("");
}

/** As iniciais do negócio num círculo neutro, ao lado do nome dele. */
export function Iniciais({ nome, className, ...props }: ComponentProps<typeof Avatar> & { nome: string }) {
  return (
    <Avatar size="lg" aria-hidden className={className} {...props}>
      <AvatarFallback className="bg-accent font-medium text-foreground/80">{iniciais(nome) || "?"}</AvatarFallback>
    </Avatar>
  );
}
