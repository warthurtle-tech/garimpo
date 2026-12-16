"use client";

import { ChevronDownIcon, ImagePlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { buscarFotosDoLead, cancelarSites, enviarFotoDoLead, gerarSiteDoLead, mudarFotoDoLead, salvarBriefing, type RespostaSite } from "@/acoes/sites";
import { Aviso, Campo } from "@/components/blocos";
import { BotaoIcone } from "@/components/botao-icone";
import { Atualizar, DoisTextos, Esperando, SEM_RESPOSTA } from "@/components/cliente";
import { EscolherIa } from "@/components/escolher-ia";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { FieldGroup } from "@/components/ui/field";
import { Item, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { CAMPOS_BRIEFING, NOME_ORIGEM, type Foto, type StatusSite, type TextosBriefing } from "@/lib/briefing";
import { nomeIa, type EscolhaIa } from "@/lib/sites/assinaturas";
import type { SituacaoSites } from "@/lib/sites/montador";
import { cn } from "@/lib/utils";

type Props = {
  negocioId: string;
  textos: TextosBriefing;
  fotos: Foto[];
  paleta: string;
  /** Alguém já conferiu e salvou. */
  revisado: boolean;
  aberto: boolean;
  status: StatusSite;
  erro: string | null;
  avisoFotos: string | null;
  /** Quem monta os sites e se dá para pedir agora. */
  sites: SituacaoSites;
  /** Qual IA está montando (claude, gemini, chatgpt, api). */
  quem: string | null;
  /** IA escolhida à mão neste pedido ("" = dividir). */
  pedida: string;
  /** Há um site pronto esperando aprovação. */
  aprovar: boolean;
  /** As prévias que já existem, entre o topo e o briefing. */
  children?: ReactNode;
};

/** Os links de foto ficam junto das fotos, não no meio dos textos. */
const TEXTOS = CAMPOS_BRIEFING.filter((c) => c.id !== "linksFotos");
const LINKS = CAMPOS_BRIEFING.find((c) => c.id === "linksFotos")!;

/** O site do negócio: as prévias prontas, o briefing e o botão que monta. */
export function BriefingSite(p: Props) {
  const router = useRouter();
  const [aberto, setAberto] = useState(p.aberto);
  const [textos, setTextos] = useState(p.textos);
  const [salvo, setSalvo] = useState(p.textos);
  const [fotos, setFotos] = useState(p.fotos);
  const [paleta, setPaleta] = useState(p.paleta);
  const [retorno, setRetorno] = useState<RespostaSite | null>(null);
  const [fazendo, setFazendo] = useState<"salvar" | "gerar" | "cancelar" | "buscar" | "enviar" | null>(null);
  const [ia, setIa] = useState<EscolhaIa>("");
  const [, iniciar] = useTransition();
  const arquivos = useRef<HTMLInputElement>(null);
  const criando = p.status === "na_fila" || p.status === "gerando";
  const mudou = CAMPOS_BRIEFING.some((c) => textos[c.id] !== salvo[c.id]);

  // Quem chega por um link para o briefing encontra ele aberto.
  useEffect(() => {
    const ver = () => window.location.hash === "#briefing" && setAberto(true);
    ver();
    window.addEventListener("hashchange", ver);
    return () => window.removeEventListener("hashchange", ver);
  }, []);

  // A fila roda no servidor (baixa fotos, completa o horário): quando a página atualiza, a tela acompanha.
  const doServidor = JSON.stringify([p.fotos, p.paleta, p.textos]);
  const [visto, setVisto] = useState(doServidor);
  if (visto !== doServidor && !fazendo) {
    setVisto(doServidor);
    setFotos(p.fotos);
    setPaleta(p.paleta);
    if (!mudou) setTextos(p.textos);
    setSalvo(p.textos);
  }

  const receber = (r: RespostaSite) => {
    if (r.fotos) setFotos(r.fotos);
    if (r.paleta !== undefined) setPaleta(r.paleta);
    setRetorno(r);
  };
  const rodar = (qual: NonNullable<typeof fazendo>, fn: () => Promise<RespostaSite>, depois?: (r: RespostaSite) => void) => {
    if (fazendo) return;
    setFazendo(qual);
    setRetorno(null);
    iniciar(async () => {
      try {
        const r = await fn();
        receber(r);
        if (r.ok) depois?.(r);
      } catch {
        setRetorno({ ok: false, mensagem: SEM_RESPOSTA });
      } finally {
        setFazendo(null);
        router.refresh();
      }
    });
  };

  const salvar = () => rodar("salvar", () => salvarBriefing(p.negocioId, textos), () => setSalvo(textos));
  const gerar = () => rodar("gerar", () => gerarSiteDoLead(p.negocioId, textos, ia), () => setSalvo(textos));
  const buscar = () =>
    rodar("buscar", () => buscarFotosDoLead(p.negocioId), (r) => {
      // O Google pode ter trazido o horário: completa só o campo que está vazio na tela.
      const h = r.textos?.horario;
      if (h && !textos.horario.trim()) {
        setTextos((t) => ({ ...t, horario: h }));
        setSalvo((t) => ({ ...t, horario: h }));
      }
    });
  const enviar = (lista: File[]) => {
    const imagens = lista.filter((f) => f.type.startsWith("image/"));
    if (!imagens.length) return;
    rodar("enviar", async () => {
      let r: RespostaSite = { ok: true };
      for (const f of imagens) {
        const d = new FormData();
        d.set("arquivo", f);
        r = await enviarFotoDoLead(p.negocioId, d);
        if (!r.ok) return r;
        receber(r);
      }
      return { ...r, mensagem: imagens.length === 1 ? "Imagem enviada." : `${imagens.length} imagens enviadas.` };
    });
  };
  const mudar = (f: Foto, acao: "logo" | "foto" | "remover") => rodar("enviar", () => mudarFotoDoLead(p.negocioId, f.arquivo, acao));
  const cancelar = () => rodar("cancelar", () => cancelarSites(p.negocioId));

  const pedida = p.sites.ias.find((i) => i.id === p.pedida);
  const porqueEspera = pedida ? (pedida.travada ? `Esperando o ${pedida.nome}. ${pedida.travada}` : p.sites.ligado ? null : p.sites.aviso) : p.sites.aviso;
  const temPrevia = !!p.children;
  const deNovo = temPrevia || p.status === "pronto";

  const preenchidos = CAMPOS_BRIEFING.filter((c) => textos[c.id].trim()).length;
  const resumo = [`${preenchidos} de ${CAMPOS_BRIEFING.length} campos`, fotos.length ? `${fotos.length} ${fotos.length === 1 ? "imagem" : "imagens"}` : "sem imagens"].join(", ");
  const selo = criando ? ({ texto: p.status === "na_fila" ? "Na fila" : "Montando", tom: "info" } as const) : p.status === "erro" ? ({ texto: "Não saiu", tom: "destructive" } as const) : null;

  const recados: ({ texto: ReactNode; tipo?: "info" | "ok" | "erro" } | false)[] = [
    p.status === "gerando" && { texto: `${p.quem && p.quem !== "api" ? `O ${nomeIa(p.quem)} está` : "A IA está"} montando a página. Leva alguns minutos; pode sair daqui.` },
    p.status === "na_fila" && { texto: porqueEspera ?? "Começa assim que uma IA estiver livre." },
    p.status === "erro" && !!p.erro && !fazendo && { texto: p.erro, tipo: "erro" },
    !criando && !retorno && !!p.sites.aviso && (!p.sites.pode || !deNovo) && {
      texto: (
        <>
          {p.sites.aviso} <Link href="/conexoes?g=ia">Abrir Conexões</Link>
        </>
      ),
    },
    !!retorno?.mensagem && { texto: retorno.mensagem, tipo: retorno.ok ? "ok" : "erro" },
    ...(retorno?.avisos ?? []).map((texto) => ({ texto })),
  ];
  const aVista = recados.filter((r) => !!r);

  const campo = (c: (typeof CAMPOS_BRIEFING)[number]) => (
    <Campo key={c.id} rotulo={c.rotulo} dica={c.dica}>
      <Textarea value={textos[c.id]} onChange={(e) => setTextos((t) => ({ ...t, [c.id]: e.target.value }))} maxLength={4000} placeholder={`Ex.: ${c.exemplo}`} style={{ minHeight: `${c.linhas * 20 + 18}px` }} />
    </Campo>
  );

  return (
    <Card id="sites" className="scroll-mt-6 gap-0 py-0 max-lg:scroll-mt-20">
      {criando && <Atualizar segundos={5} />}
      <CardHeader className="items-center py-3.5 max-sm:has-data-[slot=card-action]:grid-cols-1">
        <CardTitle className="flex items-center gap-2">
          Site
          {selo && <Badge variant={selo.tom}>{selo.texto}</Badge>}
        </CardTitle>
        {(p.status === "na_fila" || !criando) && (
          <CardAction className="row-span-1 flex items-center gap-2 self-center max-sm:col-start-1 max-sm:row-start-2 max-sm:mt-2 max-sm:w-full">
            {p.status === "na_fila" ? (
              <Button variant="outline" size="sm" onClick={cancelar} disabled={!!fazendo}>
                Tirar da fila
              </Button>
            ) : (
              <>
                <EscolherIa ias={p.sites.ias} valor={ia} aoMudar={setIa} desligado={!!fazendo} size="sm" className="max-sm:flex-1 sm:w-auto" />
                <Button variant={deNovo ? "outline" : "default"} size="sm" onClick={gerar} disabled={!!fazendo || !p.sites.pode}>
                  <DoisTextos um={deNovo ? "Gerar de novo" : "Gerar site"} outro={<Esperando />} trocado={fazendo === "gerar"} />
                </Button>
              </>
            )}
          </CardAction>
        )}
      </CardHeader>

      {aVista.length > 0 && (
        <CardContent className="gap-2 pb-4">
          {aVista.map((r, n) => (
            <Aviso key={n} tipo={r.tipo}>
              <span className="whitespace-pre-line wrap-anywhere">{r.texto}</span>
            </Aviso>
          ))}
        </CardContent>
      )}

      {p.children && <CardContent className="border-t py-4 sm:py-5">{p.children}</CardContent>}

      <Collapsible open={aberto} onOpenChange={setAberto} id="briefing" className="scroll-mt-6 border-t max-lg:scroll-mt-20">
        <Item variant="row" render={<CollapsibleTrigger />} className="text-left hover:bg-muted">
          <ItemContent>
            <ItemTitle>Briefing</ItemTitle>
            <ItemDescription>
              {resumo}
              {!p.revisado && preenchidos > 0 && ". Preenchido sozinho, confira antes de gerar."}
            </ItemDescription>
          </ItemContent>
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            <span className="max-sm:sr-only">{aberto ? "Fechar" : "Editar"}</span>
            <ChevronDownIcon className={cn("size-4 transition-transform duration-200 ease-curva", aberto && "rotate-180")} aria-hidden />
          </span>
        </Item>
        <CollapsibleContent keepMounted className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-curva data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
          <FieldGroup className="px-4 pt-2 pb-5 sm:px-5">
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">{TEXTOS.map(campo)}</div>

            <Separator />

            <section
              aria-label="Logo e fotos"
              className="flex flex-col gap-4"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                enviar([...e.dataTransfer.files]);
              }}
              onPaste={(e) => e.clipboardData.files.length && enviar([...e.clipboardData.files])}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h3 className="font-medium tracking-normal">Logo e fotos</h3>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={buscar} disabled={!!fazendo}>
                    <SearchIcon data-icon="inline-start" />
                    <DoisTextos um="Buscar no Instagram e no Google" outro={<Esperando texto="Buscando…" />} trocado={fazendo === "buscar"} />
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => arquivos.current?.click()} disabled={!!fazendo}>
                    <ImagePlusIcon data-icon="inline-start" />
                    <DoisTextos um="Enviar imagens" outro={<Esperando texto="Enviando…" />} trocado={fazendo === "enviar"} />
                  </Button>
                  <input
                    ref={arquivos}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    aria-label="Enviar logo ou fotos"
                    onChange={(e) => {
                      enviar([...(e.target.files ?? [])]);
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>
              {fotos.length ? (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {fotos.map((f) => {
                    const logo = f.tipo === "logo";
                    return (
                      <li key={f.arquivo} className="flex flex-col gap-1">
                        <div className="relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/fotos/${p.negocioId}/${f.arquivo}`}
                            alt={logo ? "Logo do negócio" : `Foto: ${NOME_ORIGEM[f.origem]}`}
                            width={f.largura}
                            height={f.altura}
                            loading="lazy"
                            className={cn("aspect-square w-full rounded-lg border bg-muted", logo ? "object-contain p-2" : "object-cover")}
                          />
                          {logo && (
                            <Badge variant="secondary" className="absolute top-1.5 left-1.5">
                              Logo
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <Button variant="ghost" size="sm" className="-ml-2.5 min-w-0 shrink font-normal" disabled={!!fazendo} onClick={() => mudar(f, logo ? "foto" : "logo")}>
                            <span className="truncate">{logo ? "Não é o logo" : "Usar como logo"}</span>
                          </Button>
                          <BotaoIcone nome={logo ? "Remover logo" : "Remover foto"} size="icon-sm" className="-mr-1.5 text-muted-foreground" disabled={!!fazendo} onClick={() => mudar(f, "remover")}>
                            <Trash2Icon />
                          </BotaoIcone>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <Empty className="border py-8">
                  <EmptyHeader>
                    <EmptyTitle className="text-sm">Nenhuma imagem</EmptyTitle>
                    <EmptyDescription>
                      Busque no Instagram e no Google ou envie as suas.<span className="pointer-coarse:hidden"> Arrastar para cá e colar com Ctrl+V também funcionam.</span>
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
              {paleta && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                  Cores da marca
                  {paleta.split(",").map((c) => (
                    <span key={c} className="size-5 rounded-md border" style={{ background: c }} title={c}>
                      <span className="sr-only">{c}</span>
                    </span>
                  ))}
                </p>
              )}
              {p.avisoFotos && !retorno && <p className="whitespace-pre-line text-muted-foreground">{p.avisoFotos}</p>}
              {campo(LINKS)}
            </section>

            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={salvar} disabled={!!fazendo}>
                <DoisTextos um="Salvar briefing" outro={<Esperando />} trocado={fazendo === "salvar"} />
              </Button>
              {mudou && !fazendo && <span className="text-muted-foreground">Há mudanças não salvas. Gerar o site também salva.</span>}
            </div>
          </FieldGroup>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
