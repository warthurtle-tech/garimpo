"use client";

import { ChevronDown, ImagePlus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { buscarFotosDoLead, cancelarSites, enviarFotoDoLead, gerarSiteDoLead, mudarFotoDoLead, salvarBriefing, type RespostaSite } from "@/acoes/sites";
import { Atualizar } from "@/components/cliente";
import { EscolherIa } from "@/components/escolher-ia";
import { Icone } from "@/components/icones";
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
  /** Há um site pronto esperando aprovação, logo abaixo em Prévias. */
  aprovar: boolean;
};

/** Briefing do site no card do lead: textos, logo e fotos, e o botão que monta o site. */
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

  const preenchidos = CAMPOS_BRIEFING.filter((c) => textos[c.id].trim()).length;
  const selo = criando ? (
    <span className="selo selo-info">{p.status === "na_fila" ? "na fila" : "criando o site…"}</span>
  ) : p.status === "erro" ? (
    <span className="selo selo-erro">não saiu</span>
  ) : p.aprovar ? (
    <span className="selo selo-alerta">para aprovar</span>
  ) : p.status === "pronto" ? (
    <span className="selo selo-ok">site pronto</span>
  ) : p.revisado ? (
    <span className="selo selo-ok">preenchido</span>
  ) : (
    <span className="selo">pré-preenchido</span>
  );

  return (
    <section className="caixa overflow-hidden" aria-labelledby={`${id}-t`}>
      {criando && <Atualizar segundos={5} />}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-3 px-5 py-4">
        <span className="icone-chip icone-chip-sm">
          <Icone nome="brilho" className="h-[17px] w-[17px]" />
        </span>
        <button type="button" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} aria-controls={id} className="min-w-0 flex-1 text-left">
          <span className="flex flex-wrap items-center gap-2">
            <span id={`${id}-t`} className="display text-[17px]">
              Briefing do site
            </span>
            {selo}
            <ChevronDown className={`h-4 w-4 text-tinta-3 transition-transform duration-200 ${aberto ? "rotate-180" : ""}`} />
          </span>
          <span className="mt-0.5 block text-[13px] text-tinta-3">
            {preenchidos} de {CAMPOS_BRIEFING.length} campos · {fotos.length ? `${fotos.length} ${fotos.length === 1 ? "imagem" : "imagens"}` : "sem imagens"}
          </span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {!criando && <EscolherIa ias={p.sites.ias} valor={ia} aoMudar={setIa} desligado={!!fazendo} />}
          {p.status === "na_fila" && (
            <button type="button" className="btn btn-linha" onClick={cancelar} disabled={!!fazendo}>
              Tirar da fila
            </button>
          )}
          <button type="button" className="btn btn-acao" onClick={gerar} disabled={!!fazendo || criando || !p.sites.pode} title={p.sites.pode ? "A IA monta o site inteiro a partir deste briefing" : (p.sites.aviso ?? undefined)}>
            {p.status === "na_fila" ? "Na fila…" : criando || fazendo === "gerar" ? "Criando…" : p.status === "pronto" ? "Gerar de novo" : "Gerar site"}
          </button>
        </div>
      </header>

      {p.status === "gerando" && <p className="border-t border-linha px-5 py-3 text-[13px] text-tinta-2">{p.quem && p.quem !== "api" ? `O ${nomeIa(p.quem)} está` : "A IA está"} montando a página. Leva alguns minutos; pode sair daqui, ela aparece em Prévias quando ficar pronta.</p>}
      {p.status === "na_fila" && <p className="border-t border-linha px-5 py-3 text-[13px] text-tinta-2">{porqueEspera ?? "Na fila: começa assim que uma IA estiver livre."}</p>}
      {p.aprovar && !criando && <p className="border-t border-linha px-5 py-3 text-[13px] text-tinta-2">Confira o site em Prévias, aqui embaixo, e aprove. Só depois disso o lead vai para “Prévia pronta” e o link pode ser enviado.</p>}
      {p.status === "erro" && p.erro && !fazendo && (
        <p role="alert" className="border-t border-linha px-5 py-3 text-[13px] text-erro">
          {p.erro}
        </p>
      )}
      {!criando && p.sites.aviso && !retorno && (
        <p className="border-t border-linha px-5 py-3 text-[13px] text-tinta-2">
          {p.sites.aviso} <Link className="link" href="/conexoes?g=ia">Abrir Conexões → IA</Link>
        </p>
      )}
      {retorno && (retorno.mensagem || retorno.avisos?.length) ? (
        <div role={retorno.ok ? "status" : "alert"} className="entra border-t border-linha px-5 py-3 text-[13px]">
          {retorno.mensagem && <p className={retorno.ok ? "text-ok" : "text-erro"}>{retorno.mensagem}</p>}
          {retorno.avisos?.map((a) => (
            <p key={a} className="mt-1 text-tinta-2">
              {a}
            </p>
          ))}
        </div>
      ) : null}

      <div id={id} className="expande grid" style={{ gridTemplateRows: aberto ? "1fr" : "0fr" }}>
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-6 border-t border-linha px-5 pb-5 pt-5" inert={!aberto}>
            {/* logo e fotos */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                enviar([...e.dataTransfer.files]);
              }}
              onPaste={(e) => enviar([...e.clipboardData.files])}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[14px] font-semibold">Logo e fotos</h3>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-linha btn-sm" onClick={buscar} disabled={!!fazendo}>
                    <Icone nome="busca" className="h-3.5 w-3.5" /> {fazendo === "buscar" ? "Buscando…" : "Buscar no Instagram e no Google"}
                  </button>
                  <button type="button" className="btn btn-linha btn-sm" onClick={() => arquivos.current?.click()} disabled={!!fazendo}>
                    <ImagePlus className="h-3.5 w-3.5" /> {fazendo === "enviar" ? "Enviando…" : "Enviar"}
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
                <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {fotos.map((f) => (
                    <li key={f.arquivo} className={`relative overflow-hidden rounded-[10px] border ${f.tipo === "logo" ? "border-acao" : "border-linha"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/fotos/${p.negocioId}/${f.arquivo}`} alt={f.tipo === "logo" ? "Logo do lead" : `Foto: ${NOME_ORIGEM[f.origem]}`} width={f.largura} height={f.altura} loading="lazy" className="aspect-square w-full bg-rebaixo object-cover" />
                      <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[12px]">
                        <button type="button" className="truncate font-medium hover:underline" disabled={!!fazendo} onClick={() => mudar(f, f.tipo === "logo" ? "foto" : "logo")} title={f.tipo === "logo" ? "Deixar de usar como logo" : "Usar como logo"}>
                          {f.tipo === "logo" ? "Logo ✓" : "É o logo"}
                        </button>
                        <button type="button" className="shrink-0 p-1 text-tinta-3 hover:text-erro" disabled={!!fazendo} onClick={() => mudar(f, "remover")} aria-label={`Remover ${f.tipo === "logo" ? "logo" : "foto"}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-[10px] border border-dashed border-linha-forte px-4 py-5 text-[13px] text-tinta-3">Busque no Instagram e no Google, ou arraste as imagens para cá. Também dá para copiar uma imagem e colar com Ctrl+V.</p>
              )}
              {paleta && (
                <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-tinta-3">
                  Cores da marca:
                  {paleta.split(",").map((c) => (
                    <span key={c} className="num inline-flex items-center gap-1.5">
                      <span className="h-4 w-4 rounded-full border border-linha" style={{ background: c }} aria-hidden />
                      {c}
                    </span>
                  ))}
                </p>
              )}
              {p.avisoFotos && !retorno && <p className="mt-3 whitespace-pre-line text-[13px] text-tinta-3">{p.avisoFotos}</p>}
            </div>

            {/* textos */}
            <div className="grid gap-4 sm:grid-cols-2">
              {CAMPOS_BRIEFING.map((c) => (
                <label key={c.id} className="block">
                  <span className="block text-[13px] font-semibold">{c.rotulo}</span>
                  <span className="mb-1.5 mt-0.5 block text-[12px] text-tinta-3">{c.dica}</span>
                  <textarea value={textos[c.id]} onChange={(e) => setTextos((t) => ({ ...t, [c.id]: e.target.value }))} rows={c.linhas} maxLength={4000} placeholder={c.exemplo} className="campo" />
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-linha" onClick={salvar} disabled={!!fazendo}>
                {fazendo === "salvar" ? "Salvando…" : "Salvar briefing"}
              </button>
              {mudou && <span className="text-[13px] text-tinta-3">Mudanças não salvas. “Gerar site” também salva.</span>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
