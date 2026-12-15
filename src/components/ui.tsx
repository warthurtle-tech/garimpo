import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

/** Topo de toda tela: o nome dela, as ações dela e, quando ajuda, uma linha do que ela faz. */
export function Cabecalho({ titulo, sub, acoes, voltar }: { titulo: ReactNode; sub?: ReactNode; acoes?: ReactNode; voltar?: { href: string; texto: string } }) {
  return (
    <header className="mb-6">
      {voltar && (
        <Link href={voltar.href} className="-ml-1 mb-1 inline-flex h-9 items-center gap-1 text-[14px] text-tinta-3 hover:text-tinta">
          <ChevronLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden /> {voltar.texto}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        {/* Sem a linha de apoio, as ações só descem quando não cabem ao lado da maior palavra do título. */}
        <div className={`min-w-0 flex-1 ${sub ? "basis-[280px]" : "basis-[min-content]"}`}>
          <h1 className="text-[24px] leading-9 wrap-break-word">{titulo}</h1>
          {sub && <p className="mt-0.5 max-w-[640px] text-[14px] text-tinta-3">{sub}</p>}
        </div>
        {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </div>
    </header>
  );
}

export function Caixa({ titulo, sub, acoes, children, className = "", corpo = "p-4 sm:p-5" }: { titulo?: ReactNode; sub?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string; corpo?: string }) {
  return (
    <section className={`caixa ${className}`}>
      {(titulo || acoes) && (
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-linha px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {titulo && <h2 className="text-[15px]">{titulo}</h2>}
            {sub && <p className="text-[13px] text-tinta-3">{sub}</p>}
          </div>
          {acoes && <div className="flex items-center gap-2">{acoes}</div>}
        </header>
      )}
      <div className={corpo}>{children}</div>
    </section>
  );
}

/** Linha de um grupo de ajustes (`caixa lista`): o que é, como está agora e o controle à direita. */
export function Linha({ titulo, selo, texto, children }: { titulo: ReactNode; selo?: ReactNode; texto?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-[60px] items-center gap-4 px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-medium [overflow-wrap:anywhere]">
          {titulo}
          {selo}
        </p>
        {texto && <p className="text-[13px] text-tinta-3 [overflow-wrap:anywhere]">{texto}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}

/** Lista ainda sem nada: por que está assim e o próximo passo. Com `dentro`, sem borda (já está num cartão). */
export function Vazio({ titulo, texto, acao, dentro = false }: { titulo: string; texto?: ReactNode; acao?: ReactNode; dentro?: boolean }) {
  return (
    <div className={`flex flex-col items-center px-6 py-12 text-center ${dentro ? "" : "caixa"}`}>
      <p className="text-[15px] font-medium">{titulo}</p>
      {texto && <p className="mt-1 max-w-[52ch] text-[14px] text-tinta-3">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

export function Campo({ rotulo, dica, children, erro }: { rotulo: ReactNode; dica?: ReactNode; children: ReactNode; erro?: string | null }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[14px] font-medium">{rotulo}</span>
      {children}
      {erro ? <span className="mt-1.5 block text-[13px] text-erro">{erro}</span> : dica ? <span className="mt-1.5 block text-[13px] text-tinta-3">{dica}</span> : null}
    </label>
  );
}

export function Aviso({ tipo = "info", children, className = "" }: { tipo?: "info" | "ok" | "alerta" | "erro"; children: ReactNode; className?: string }) {
  const cor = { info: "bg-info-suave text-info", ok: "bg-ok-suave text-ok", alerta: "bg-alerta-suave text-alerta", erro: "bg-erro-suave text-erro" }[tipo];
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={`rounded-lg px-3.5 py-2.5 text-[14px] ${cor} ${className}`}>
      {children}
    </div>
  );
}

export type ItemNumero = { rotulo: string; valor: ReactNode; apoio?: ReactNode; href?: string };

/** Números de destaque numa faixa só, separados por uma linha fina. Com `href`, o número leva à tela dele. */
export function Numeros({ itens, className = "" }: { itens: ItemNumero[]; className?: string }) {
  const colunas = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "lg:grid-cols-4" }[itens.length] ?? "lg:grid-cols-4";
  // O valor mais comprido manda no tamanho de todos: senão o maior número da faixa ficaria com a menor letra.
  const letras = Math.max(1, ...itens.map((i) => (typeof i.valor === "string" || typeof i.valor === "number" ? String(i.valor).length : 1)));
  // Valor de milhões no celular mais estreito: um por linha, para não quebrar no meio.
  const empilha = letras > 13;
  return (
    <dl className={`caixa grid grid-cols-2 gap-px overflow-hidden bg-linha ${empilha ? "max-[359px]:grid-cols-1" : ""} ${colunas} ${className}`} style={{ "--letras": letras } as CSSProperties}>
      {itens.map((i, n) => {
        const miolo = (
          <>
            <dt className="text-[13px] text-tinta-3">{i.rotulo}</dt>
            <dd className="num num-destaque mt-1 font-medium leading-8">{i.valor}</dd>
            {i.apoio && <dd className="text-[13px] text-tinta-3">{i.apoio}</dd>}
          </>
        );
        // Número ímpar no celular: o último ocupa a linha toda, sem buraco.
        const sozinho = itens.length % 2 && n === itens.length - 1 ? (empilha ? "min-[360px]:max-sm:col-span-2" : "max-sm:col-span-2") : "";
        const classe = `@container bg-superficie px-4 py-3.5 sm:px-5 ${sozinho}`;
        return i.href ? (
          <Link key={i.rotulo} href={i.href} className={`linha-clicavel block focus-visible:outline-offset-[-2px] ${classe}`}>
            {miolo}
          </Link>
        ) : (
          <div key={i.rotulo} className={classe}>
            {miolo}
          </div>
        );
      })}
    </dl>
  );
}

export type ItemBarra = { chave: string; nome: ReactNode; dica?: string; valor: ReactNode; tamanho: number };

/** Do maior para o menor, com uma barra fina embaixo de cada um: dá para comparar sem ler os números. */
export function Barras({ itens }: { itens: ItemBarra[] }) {
  const maior = Math.max(...itens.map((i) => i.tamanho), Number.MIN_VALUE);
  return (
    <ul className="space-y-3">
      {itens.map((i) => (
        <li key={i.chave} className="text-[14px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate" title={i.dica}>
              {i.nome}
            </span>
            <span className="num shrink-0 text-tinta-2">{i.valor}</span>
          </div>
          <span className="mt-1.5 block h-1 rounded-full bg-info/60" style={{ width: `${Math.max(1, (i.tamanho / maior) * 100)}%` }} aria-hidden />
        </li>
      ))}
    </ul>
  );
}

/** Cor só para o que pede atenção ou já deu certo; o resto do caminho é neutro. */
const CORES_ETAPA: Record<string, string> = {
  RESPONDEU: "selo-info",
  FECHADO: "selo-ok",
  PRODUCAO: "selo-ok",
  ENTREGUE: "selo-ok",
};
export function SeloEtapa({ etapa, nome }: { etapa: string; nome: string }) {
  return <span className={`selo ${CORES_ETAPA[etapa] ?? ""}`}>{nome}</span>;
}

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
  return data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function dataHora(d: Date | string | null | undefined) {
  if (!d) return "sem data";
  return new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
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

/** Iniciais do negócio num quadrado neutro. */
export function Avatar({ nome, tamanho = 40 }: { nome: string; tamanho?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 select-none place-items-center bg-realce font-medium text-tinta-2 in-aria-[current=true]:bg-superficie"
      style={{ width: tamanho, height: tamanho, borderRadius: Math.round(tamanho * 0.24), fontSize: Math.max(11, Math.round(tamanho * 0.34)) }}
    >
      {iniciais(nome) || "?"}
    </span>
  );
}
