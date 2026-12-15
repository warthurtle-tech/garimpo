"use client";

import { ChevronDown, ImagePlus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";

import { buscarFotosDoLead, cancelarSites, enviarFotoDoLead, gerarSiteDoLead, mudarFotoDoLead, salvarBriefing, type RespostaSite } from "@/acoes/sites";
import { Atualizar, DoisTextos } from "@/components/cliente";
import { EscolherIa } from "@/components/escolher-ia";
import { CAMPOS_BRIEFING, NOME_ORIGEM, type Foto, type StatusSite, type TextosBriefing } from "@/lib/briefing";
import { nomeIa, type EscolhaIa } from "@/lib/sites/assinaturas";
import type { SituacaoSites } from "@/lib/sites/montador";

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
  const id = useId();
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
        setRetorno({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." });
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
  const selo = criando ? { texto: p.status === "na_fila" ? "Na fila" : "Montando", classe: "selo-info" } : p.status === "erro" ? { texto: "Não saiu", classe: "selo-erro" } : null;

  const campo = (c: (typeof CAMPOS_BRIEFING)[number]) => (
    <label key={c.id} className="block">
      <span className="mb-1.5 block text-[14px] font-medium">{c.rotulo}</span>
      <textarea value={textos[c.id]} onChange={(e) => setTextos((t) => ({ ...t, [c.id]: e.target.value }))} rows={c.linhas} maxLength={4000} placeholder={`Ex.: ${c.exemplo}`} aria-describedby={`${id}-${c.id}`} className="campo [field-sizing:content]" style={{ minHeight: `${c.linhas * 23 + 20}px` }} />
      <span id={`${id}-${c.id}`} className="mt-1 block text-[13px] text-tinta-3">
        {c.dica}
      </span>
    </label>
  );

  return (
    <section id="sites" className="caixa scroll-mt-6 max-lg:scroll-mt-20" aria-labelledby={`${id}-t`}>
      {criando && <Atualizar segundos={5} />}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <h2 id={`${id}-t`} className="text-[15px]">
            Site
          </h2>
          {selo && <span className={`selo ${selo.classe}`}>{selo.texto}</span>}
        </div>
        <div className="flex items-center gap-2 max-sm:w-full">
          {p.status === "na_fila" ? (
            <button type="button" className="btn btn-linha btn-sm" onClick={cancelar} disabled={!!fazendo}>
              Tirar da fila
            </button>
          ) : criando ? null : (
            <>
              <EscolherIa ias={p.sites.ias} valor={ia} aoMudar={setIa} desligado={!!fazendo} className="campo-sm max-sm:flex-1 sm:w-auto" />
              <button type="button" className={`btn btn-sm ${deNovo ? "btn-linha" : "btn-acao"}`} onClick={gerar} disabled={!!fazendo || !p.sites.pode}>
                <DoisTextos um={deNovo ? "Gerar de novo" : "Gerar site"} outro="Enviando…" trocado={fazendo === "gerar"} />
              </button>
            </>
          )}
        </div>
      </header>

      <Linhas
        linhas={[
          p.status === "gerando" && { texto: `${p.quem && p.quem !== "api" ? `O ${nomeIa(p.quem)} está` : "A IA está"} montando a página. Leva alguns minutos; pode sair daqui.` },
          p.status === "na_fila" && { texto: porqueEspera ?? "Começa assim que uma IA estiver livre." },
          p.status === "erro" && !!p.erro && !fazendo && { texto: p.erro, erro: true },
          !criando && !retorno && !!p.sites.aviso && (!p.sites.pode || !deNovo) && {
            texto: (
              <>
                {p.sites.aviso}{" "}
                <Link className="link" href="/conexoes?g=ia">
                  Abrir Conexões
                </Link>
              </>
            ),
          },
          !!retorno?.mensagem && { texto: retorno.mensagem, erro: !retorno.ok, ok: retorno.ok },
          ...(retorno?.avisos ?? []).map((a) => ({ texto: a })),
        ]}
      />

      {p.children && <div className="border-t border-linha p-4 sm:p-5">{p.children}</div>}

      <div id="briefing" className="scroll-mt-6 border-t border-linha max-lg:scroll-mt-20">
        <button type="button" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} aria-controls={id} className="linha-clicavel flex min-h-[56px] w-full items-center gap-3 rounded-b-[11px] px-4 py-2.5 text-left focus-visible:outline-offset-[-2px] sm:px-5">
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-medium">Briefing</span>
            <span className="block text-[13px] text-tinta-3">
              {resumo}
              {!p.revisado && preenchidos > 0 && ". Preenchido sozinho, confira antes de gerar."}
            </span>
          </span>
          <span className="text-[13px] text-tinta-3 max-sm:hidden">{aberto ? "Fechar" : "Editar"}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-tinta-3 transition-transform duration-200 ease-[var(--curva)] ${aberto ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <div id={id} className="expande" data-aberto={aberto}>
          <div className="min-h-0 overflow-hidden" inert={!aberto}>
            <div className="flex flex-col gap-6 px-4 pb-5 pt-2 sm:px-5">
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">{TEXTOS.map(campo)}</div>

              <div
                className="border-t border-linha pt-5"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  enviar([...e.dataTransfer.files]);
                }}
                onPaste={(e) => e.clipboardData.files.length && enviar([...e.clipboardData.files])}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <h3 className="text-[14px] font-medium tracking-normal">Logo e fotos</h3>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-linha btn-sm" onClick={buscar} disabled={!!fazendo}>
                      <Search className="h-3.5 w-3.5" aria-hidden />
                      <DoisTextos um="Buscar no Instagram e no Google" outro="Buscando…" trocado={fazendo === "buscar"} />
                    </button>
                    <button type="button" className="btn btn-linha btn-sm" onClick={() => arquivos.current?.click()} disabled={!!fazendo}>
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden />
                      <DoisTextos um="Enviar imagens" outro="Enviando…" trocado={fazendo === "enviar"} />
                    </button>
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
                  <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {fotos.map((f) => {
                      const logo = f.tipo === "logo";
                      return (
                        <li key={f.arquivo}>
                          <div className="relative">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/api/fotos/${p.negocioId}/${f.arquivo}`} alt={logo ? "Logo do negócio" : `Foto: ${NOME_ORIGEM[f.origem]}`} width={f.largura} height={f.altura} loading="lazy" className={`aspect-square w-full rounded-lg border border-linha bg-rebaixo ${logo ? "object-contain p-2" : "object-cover"}`} />
                            {logo && <span className="selo absolute left-1.5 top-1.5">Logo</span>}
                          </div>
                          <div className="mt-1 flex items-center justify-between">
                            <button type="button" className="min-h-8 truncate text-left text-[13px] text-tinta-2 hover:text-tinta pointer-coarse:min-h-11" disabled={!!fazendo} onClick={() => mudar(f, logo ? "foto" : "logo")}>
                              {logo ? "Não é o logo" : "Usar como logo"}
                            </button>
                            <button type="button" className="btn btn-fantasma btn-sm btn-icone -mr-1.5" disabled={!!fazendo} onClick={() => mudar(f, "remover")} aria-label={logo ? "Remover logo" : "Remover foto"}>
                              <Trash2 className="h-4 w-4" strokeWidth={1.8} aria-hidden />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-linha-forte px-4 py-5 text-[14px] text-tinta-3">
                    Nenhuma imagem. Busque no Instagram e no Google ou envie as suas.<span className="pointer-coarse:hidden"> Arrastar para cá e colar com Ctrl+V também funcionam.</span>
                  </p>
                )}
                {paleta && (
                  <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-tinta-3">
                    Cores da marca
                    {paleta.split(",").map((c) => (
                      <span key={c} className="h-5 w-5 rounded-md border border-linha" style={{ background: c }} title={c}>
                        <span className="sr-only">{c}</span>
                      </span>
                    ))}
                  </p>
                )}
                {p.avisoFotos && !retorno && <p className="mt-3 whitespace-pre-line text-[13px] text-tinta-3">{p.avisoFotos}</p>}
                <div className="mt-5">{campo(LINKS)}</div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn btn-linha" onClick={salvar} disabled={!!fazendo}>
                  <DoisTextos um="Salvar briefing" outro="Salvando…" trocado={fazendo === "salvar"} />
                </button>
                {mudou && !fazendo && <span className="text-[13px] text-tinta-3">Há mudanças não salvas. Gerar o site também salva.</span>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

type LinhaAviso = { texto: ReactNode; erro?: boolean; ok?: boolean };

/** Recados do site, um embaixo do outro: o que está acontecendo e o que falta. */
function Linhas({ linhas }: { linhas: (LinhaAviso | false)[] }) {
  return linhas.map(
    (l, i) =>
      l && (
        <p key={i} role={l.erro ? "alert" : "status"} className={`border-t border-linha px-4 py-3 text-[14px] [overflow-wrap:anywhere] sm:px-5 ${l.erro ? "text-erro" : l.ok ? "text-ok" : "text-tinta-2"}`}>
          {l.texto}
        </p>
      ),
  );
}
