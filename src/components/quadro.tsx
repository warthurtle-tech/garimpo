"use client";

import { ArrowRightLeftIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";

import { moverCartao } from "@/acoes/operacao";
import { gerarSitesEmLote, type RespostaSite } from "@/acoes/sites";
import { Faixa } from "@/components/abas";
import { AprovarSite } from "@/components/aprovar-site";
import { Aviso, BotaoLink, Conta } from "@/components/blocos";
import { DoisTextos, Esperando, SEM_RESPOSTA } from "@/components/cliente";
import { EscolherIa } from "@/components/escolher-ia";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { createDropdownMenuHandle, DropdownMenu, DropdownMenuContent, DropdownMenuGroup, type DropdownMenuHandle, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import type { StatusSite } from "@/lib/briefing";
import { ETAPAS } from "@/lib/etapas";
import type { EscolhaIa } from "@/lib/sites/assinaturas";
import type { SituacaoSites } from "@/lib/sites/montador";
import { cn } from "@/lib/utils";

export type Cartao = {
  id: string;
  nome: string;
  cidade: string | null;
  etapa: string;
  ultimo: string | null;
  quando: string;
  valor: string | null;
  alerta: string | null;
  briefing: { revisado: boolean; site: StatusSite; erro: string | null } | null;
  /** Site da IA esperando aprovação. */
  aprovar: { id: string; slug: string } | null;
};

const criando = (c: Cartao) => c.briefing?.site === "na_fila" || c.briefing?.site === "gerando";
/** Dá para pedir o site: tem briefing e não está sendo criado agora. */
const podeGerar = (c: Cartao) => !!c.briefing && !criando(c);

/** Só o que pede atenção vira selo; cartão sem novidade fica limpo. */
function seloDe(c: Cartao): { tom: "secondary" | "info" | "warning" | "destructive"; texto: string; dica?: string } | null {
  const b = c.briefing;
  if (b?.site === "na_fila") return { tom: "info", texto: "Site na fila" };
  if (b?.site === "gerando") return { tom: "info", texto: "Criando o site" };
  if (c.aprovar) return { tom: "warning", texto: "Site para aprovar" };
  if (b?.site === "erro") return { tom: "destructive", texto: "Site não saiu", dica: b.erro ?? undefined };
  if (c.alerta) return { tom: "secondary", texto: c.alerta };
  if (b && c.etapa === "BRIEFING") return { tom: "secondary", texto: b.revisado ? "Briefing pronto" : "Briefing a conferir" };
  return null;
}

/** Esteira: uma coluna por etapa. No computador arrasta; no celular mostra uma etapa por vez e move pelo menu do cartão. */
export function Quadro({ cartoes, sites, busca = "" }: { cartoes: Cartao[]; sites: SituacaoSites; busca?: string }) {
  const [, iniciar] = useTransition();
  const [lista, mover] = useOptimistic(cartoes, (atual, { id, etapa }: { id: string; etapa: string }) => atual.map((c) => (c.id === id ? { ...c, etapa } : c)));
  const [sobre, setSobre] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string>(() => ETAPAS.find((e) => cartoes.some((c) => c.etapa === e.id))?.id ?? ETAPAS[0].id);
  // Busca nova no celular: se a etapa aberta ficou sem ninguém, mostra a primeira que tem resultado.
  const [buscaVista, setBuscaVista] = useState(busca);
  if (buscaVista !== busca) {
    setBuscaVista(busca);
    const achada = cartoes.some((c) => c.etapa === aberta) ? null : ETAPAS.find((e) => cartoes.some((c) => c.etapa === e.id));
    if (achada) setAberta(achada.id);
  }
  const quadro = useRef<HTMLDivElement>(null);
  // Um menu só para o quadro inteiro: cada cartão tem o botão, e o menu sabe quem chamou.
  const [menu] = useState(() => createDropdownMenuHandle<Cartao>());
  // Seleção para gerar sites em lote
  const router = useRouter();
  const [selecionando, setSelecionando] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [ia, setIa] = useState<EscolhaIa>("");
  const [retorno, setRetorno] = useState<RespostaSite | null>(null);
  const [pedindo, pedir] = useTransition();

  const irPara = (etapa: string, suave = true) => {
    setAberta(etapa);
    const alvo = document.getElementById(etapa);
    if (!alvo || !quadro.current?.contains(alvo)) return;
    quadro.current.scrollTo({ left: alvo.offsetLeft - quadro.current.offsetLeft - parseFloat(getComputedStyle(quadro.current).paddingLeft), behavior: suave && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  };
  // Vindo da Visão geral com a etapa no endereço (/esteira#NEGOCIANDO).
  useEffect(() => {
    const pedida = window.location.hash.slice(1);
    if (ETAPAS.some((e) => e.id === pedida)) irPara(pedida, false);
  }, []);

  const aptos = lista.filter(podeGerar);
  const escolhidos = aptos.filter((c) => marcados.has(c.id));
  const marcar = (id: string) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const sair = () => {
    setSelecionando(false);
    setMarcados(new Set());
  };
  const gerar = () =>
    pedir(async () => {
      const r = await gerarSitesEmLote(escolhidos.map((c) => c.id), ia).catch((): RespostaSite => ({ ok: false, mensagem: SEM_RESPOSTA }));
      setRetorno(r);
      if (r.ok) sair();
      router.refresh();
    });

  const soltar = (id: string, etapa: string) => {
    if (!lista.some((c) => c.id === id) || lista.find((c) => c.id === id)?.etapa === etapa) return;
    iniciar(async () => {
      mover({ id, etapa });
      const r = await moverCartao(id, etapa).catch(() => ({ ok: false, mensagem: SEM_RESPOSTA }));
      if (r && !r.ok) toast.add({ title: r.mensagem, type: "error" });
    });
  };

  return (
    <>
      {selecionando ? (
        <div className="mb-3 flex min-h-9 flex-wrap items-center gap-2 lg:px-10">
          <Button size="sm" onClick={gerar} disabled={!escolhidos.length || pedindo || !sites.pode}>
            <DoisTextos um={escolhidos.length ? `Gerar ${escolhidos.length} ${escolhidos.length === 1 ? "site" : "sites"}` : "Gerar sites"} outro={<Esperando />} trocado={pedindo} />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setMarcados(new Set(escolhidos.length === aptos.length ? [] : aptos.map((c) => c.id)))} disabled={pedindo}>
            {escolhidos.length === aptos.length ? "Desmarcar todos" : `Marcar os ${aptos.length} com briefing`}
          </Button>
          <EscolherIa ias={sites.ias} valor={ia} aoMudar={setIa} desligado={pedindo} size="sm" className="w-fit" />
          <Button variant="ghost" size="sm" onClick={sair} disabled={pedindo}>
            Cancelar
          </Button>
          <span className="text-muted-foreground">{sites.aviso ?? (sites.por === "api" ? "Cada site é uma chamada à IA, com custo em Custos." : "Saem das suas assinaturas, sem custo extra.")}</span>
        </div>
      ) : (
        <div className="mb-3 flex items-center gap-3 lg:px-10">
          <nav aria-label="Etapas" className="-mx-4 min-w-0 flex-1 sm:-mx-8 lg:mx-0 lg:-ml-2.5">
            <Faixa className="gap-0.5 px-4 sm:px-8 lg:mask-r-from-[calc(100%-32px)] lg:pr-8 lg:pl-0">
              {ETAPAS.map((e) => (
                <Button
                  key={e.id}
                  variant="ghost"
                  size="sm"
                  onClick={() => irPara(e.id)}
                  aria-current={aberta === e.id ? "true" : undefined}
                  className="font-normal text-foreground/80 focus-visible:ring-inset max-lg:aria-[current]:bg-accent max-lg:aria-[current]:font-medium max-lg:aria-[current]:text-foreground"
                >
                  {e.nome}
                  <Conta>{lista.filter((c) => c.etapa === e.id).length}</Conta>
                </Button>
              ))}
            </Faixa>
          </nav>
          {aptos.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="max-lg:hidden"
              onClick={() => {
                setRetorno(null);
                setSelecionando(true);
              }}
            >
              Gerar vários sites
            </Button>
          )}
        </div>
      )}

      {retorno?.mensagem && (
        <div className="mb-3 lg:px-10">
          <Aviso tipo={retorno.ok ? "ok" : "erro"}>{retorno.mensagem}</Aviso>
        </div>
      )}

      <div ref={quadro} className="flex gap-3 overscroll-x-contain lg:min-h-0 lg:flex-1 lg:overflow-x-auto lg:px-10 lg:pb-5">
        {ETAPAS.map((e) => {
          const daqui = lista.filter((c) => c.etapa === e.id);
          return (
            <section
              key={e.id}
              id={e.id}
              aria-label={e.nome}
              onDragOver={(ev) => {
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={(ev) => {
                if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setSobre((s) => (s === e.id ? null : s));
              }}
              onDrop={(ev) => {
                ev.preventDefault();
                setSobre(null);
                soltar(ev.dataTransfer.getData("text/plain"), e.id);
              }}
              className={cn("flex min-w-0 flex-col max-lg:w-full lg:w-66 lg:shrink-0 lg:rounded-xl lg:bg-muted", aberta !== e.id && "max-lg:hidden", sobre === e.id && "outline-2 -outline-offset-2 outline-ring")}
            >
              <header className="flex shrink-0 items-center gap-2 px-3 pt-3 pb-2 max-lg:hidden" title={e.dica}>
                <h2 className="truncate font-medium tracking-normal">{e.nome}</h2>
                <Conta>{daqui.length}</Conta>
              </header>
              <p className="pb-3 text-muted-foreground lg:hidden">{e.dica}</p>
              <ol className="rolagem flex min-h-16 flex-col gap-2 max-lg:overflow-visible lg:flex-1 lg:px-2 lg:pb-2">
                {daqui.map((c) => (
                  <CartaoNegocio
                    key={c.id}
                    c={c}
                    menu={menu}
                    arrastado={arrastando === c.id}
                    aoArrastar={(sim) => setArrastando(sim ? c.id : null)}
                    selecao={selecionando ? { pode: podeGerar(c) && !pedindo, marcado: marcados.has(c.id) && podeGerar(c), marcar: () => marcar(c.id) } : null}
                  />
                ))}
                {!daqui.length && <li className="py-8 text-center text-muted-foreground lg:hidden">Ninguém nesta etapa.</li>}
              </ol>
            </section>
          );
        })}
      </div>

      <DropdownMenu handle={menu}>
        {({ payload: c }) => (
          <DropdownMenuContent align="end">
            {c && (
              <DropdownMenuGroup>
                <DropdownMenuLabel>Mover para</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={c.etapa} onValueChange={(etapa: string) => soltar(c.id, etapa)}>
                  {ETAPAS.map((x) => (
                    <DropdownMenuRadioItem key={x.id} value={x.id} closeOnClick>
                      {x.nome}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            )}
          </DropdownMenuContent>
        )}
      </DropdownMenu>
    </>
  );
}

type Selecao = { pode: boolean; marcado: boolean; marcar: () => void } | null;

function CartaoNegocio({ c, menu, arrastado, aoArrastar, selecao }: { c: Cartao; menu: DropdownMenuHandle<Cartao>; arrastado: boolean; aoArrastar: (sim: boolean) => void; selecao: Selecao }) {
  const selo = seloDe(c);
  return (
    <Item
      variant="outline"
      size="sm"
      render={<li />}
      draggable={!selecao}
      onDragStart={(ev) => {
        ev.dataTransfer.setData("text/plain", c.id);
        ev.dataTransfer.effectAllowed = "move";
        aoArrastar(true);
      }}
      onDragEnd={() => aoArrastar(false)}
      className={cn("relative shrink-0 items-start gap-2 rounded-lg bg-card p-3 hover:border-input", (arrastado || (selecao && !selecao.pode)) && "opacity-50")}
    >
      {selecao && (
        <Checkbox checked={selecao.marcado} disabled={!selecao.pode} onCheckedChange={selecao.marcar} aria-label={`Gerar site de ${c.nome}`} title={selecao.pode ? undefined : c.briefing ? "O site já está sendo criado" : "Sem briefing"} className="mt-0.5" />
      )}
      <ItemContent>
        <ItemTitle>
          {selecao ? (
            c.nome
          ) : (
            // O cartão inteiro abre a ficha; os botões de dentro ficam por cima.
            <Link href={`/negocios/${c.id}`} draggable={false} className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
              {c.nome}
            </Link>
          )}
        </ItemTitle>
        <ItemDescription className="truncate">
          <span className="tabular-nums">{c.quando}</span>
          {c.cidade ? ` · ${c.cidade}` : ""}
        </ItemDescription>
      </ItemContent>
      {!selecao && (
        <ItemActions>
          <DropdownMenuTrigger handle={menu} payload={c} render={<Button variant="ghost" size="icon-sm" className="relative -mt-1.5 -mr-1.5 text-muted-foreground" aria-label={`Mover ${c.nome} para outra etapa`} title="Mover para outra etapa" />}>
            <ArrowRightLeftIcon />
          </DropdownMenuTrigger>
        </ItemActions>
      )}
      {c.ultimo && <p className="min-w-0 basis-full truncate text-foreground/80">{c.ultimo}</p>}
      {(selo || c.valor) && (
        <ItemFooter className="flex-wrap justify-start gap-1.5">
          {c.valor && <span className="font-medium text-success tabular-nums">{c.valor}</span>}
          {selo && (
            <Badge variant={selo.tom} title={selo.dica}>
              {selo.texto}
            </Badge>
          )}
        </ItemFooter>
      )}
      {c.aprovar && !selecao && (
        <ItemFooter className="relative flex-wrap justify-start gap-1.5">
          <AprovarSite previaId={c.aprovar.id} nome={c.nome} />
          <BotaoLink href={`/p/${c.aprovar.slug}`} novaAba variant="outline" size="sm" aria-label={`Ver o site de ${c.nome}`}>
            Ver o site
          </BotaoLink>
        </ItemFooter>
      )}
    </Item>
  );
}
