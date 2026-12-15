"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";

import { adicionarLugar, buscarNoRastro, type ResultadoBusca } from "@/acoes/operacao";
import { CampoCidade } from "@/components/campo-cidade";
import { juntar, LinhaFontes, nomeFonte } from "@/components/fontes-rastro";
import { ehCelular, Sinais } from "@/components/lugar";
import { Aviso, Campo } from "@/components/ui";
import type { Lugar } from "@/lib/rastro";
import { temSiteProprio } from "@/lib/site";

const SUGESTOES = ["barbearia", "clínica de estética", "pet shop", "dentista", "advogado", "nutricionista", "academia", "restaurante"];

const MODOS = [
  { id: "tipo", nome: "Vários de um tipo" },
  { id: "nome", nome: "Um pelo nome" },
] as const;

export function BuscaRastro({ fontes }: { fontes: string[] }) {
  const [estado, buscar, buscando] = useActionState(buscarNoRastro, null);
  const [modo, setModo] = useState<"tipo" | "nome">("tipo");
  const [cidade, setCidade] = useState("");
  const [termo, setTermo] = useState("");
  const [limite, setLimite] = useState("5");
  const [semSite, setSemSite] = useState(false);
  const porTipo = modo === "tipo";

  return (
    <>
      <form action={buscar} className="caixa p-4 sm:p-5">
        <input type="hidden" name="semSite" value={semSite && porTipo ? "1" : "0"} />
        <div className="segmento" role="radiogroup" aria-label="Tipo de busca">
          {MODOS.map((m) => (
            <label key={m.id}>
              <input type="radio" name="modo" value={m.id} checked={modo === m.id} onChange={() => setModo(m.id)} className="sr-only" />
              {m.nome}
            </label>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-end md:gap-3">
          <Campo rotulo={porTipo ? "O que procurar" : "Nome do negócio"}>
            <input
              name="termo"
              required
              minLength={2}
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder={porTipo ? "Ex.: barbearia" : "Ex.: Barbearia do Zé"}
              enterKeyHint="search"
              className="campo"
            />
          </Campo>
          <Campo rotulo="Cidade">
            <CampoCidade valor={cidade} aoMudar={setCidade} required placeholder="Ex.: Passo Fundo, RS" />
          </Campo>
          <button type="submit" disabled={buscando || !fontes.length} className="btn btn-acao h-10 px-6 pointer-coarse:h-11">
            Buscar
          </button>
        </div>

        {porTipo && !termo && !estado && (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Sugestões">
            {SUGESTOES.map((s) => (
              <button key={s} type="button" onClick={() => setTermo(s)} className="chip">
                {s}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-linha pt-4">
          {porTipo && (
            <>
              <label className="flex items-center gap-2 text-[14px]">
                Trazer até
                <select name="limite" value={limite} onChange={(e) => setLimite(e.target.value)} className="campo campo-sm w-auto">
                  {["3", "5", "10", "20"].map((n) => (
                    <option key={n} value={n}>
                      {n} lugares
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
                <input type="checkbox" checked={semSite} onChange={(e) => setSemSite(e.target.checked)} className="caixinha" />
                Só quem não tem site
              </label>
            </>
          )}
          {fontes.length > 0 && <LinhaFontes ligadas={fontes} />}
        </div>
      </form>

      <div aria-live="polite">{buscando ? <Procurando termo={termo} cidade={cidade} demora={fontes.includes("rastro")} /> : estado && <Achados estado={estado} cidade={cidade} />}</div>
    </>
  );
}

/** A busca no Google Maps passa de um minuto: o relógio mostra que ela segue viva. */
function Procurando({ termo, cidade, demora }: { termo: string; cidade: string; demora: boolean }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const inicio = Date.now();
    const t = setInterval(() => setS(Math.round((Date.now() - inicio) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="caixa mt-5 flex items-center gap-4 px-4 py-5 sm:px-5">
      <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-tinta-3" strokeWidth={1.8} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium [overflow-wrap:anywhere]">
          Procurando {termo} em {cidade}
        </p>
        <p className="text-[14px] text-tinta-3">{demora ? "O Google Maps pode levar até 3 minutos. Deixe esta tela aberta." : "Costuma levar poucos segundos."}</p>
      </div>
      <span className="num shrink-0 text-[14px] text-tinta-3" aria-hidden>
        {s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`}
      </span>
    </div>
  );
}

function Achados({ estado, cidade }: { estado: NonNullable<ResultadoBusca>; cidade: string }) {
  const lugares = estado.lugares ?? [];
  const semSite = lugares.filter((l) => !temSiteProprio(l.site)).length;
  const emOportunidades = estado.buscaId ? `/oportunidades?busca=${estado.buscaId}` : "/oportunidades";
  const jaTinha = (estado.total ?? 0) - (estado.novos ?? 0);
  return (
    <div className="mt-5 space-y-3">
      {estado.mensagem && <Aviso tipo={estado.ok ? "alerta" : "erro"}>{estado.mensagem}</Aviso>}
      {!!estado.avisos?.length && (
        <Aviso tipo="alerta">
          {estado.avisos.map((a) => (
            <p key={a} className="[overflow-wrap:anywhere]">
              {a}
            </p>
          ))}
        </Aviso>
      )}
      {lugares.length > 0 && (
        <section className="caixa">
          <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-linha px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <h2 className="text-[15px]">
                {lugares.length === 1 ? "1 lugar" : `${lugares.length} lugares`}, {semSite === lugares.length ? "nenhum com site próprio" : `${semSite} sem site próprio`}
              </h2>
              {!!estado.total && (
                <p className="text-[13px] text-tinta-3">
                  {estado.novos ? `${estado.novos} ${estado.novos === 1 ? "novo" : "novos"} em Oportunidades` : "Nenhum novo em Oportunidades"}
                  {jaTinha > 0 && `, ${jaTinha} já ${jaTinha === 1 ? "estava" : "estavam"} lá`}
                  {!!estado.fontes?.length && `. Achados em ${juntar(estado.fontes.map(nomeFonte))}`}
                </p>
              )}
            </div>
            <Link href={emOportunidades} className="btn btn-linha btn-sm">
              Ver no mapa
            </Link>
          </header>
          <ul className="lista">
            {lugares.map((l) => (
              <Linha key={l.placeId ?? l.nome} lugar={l} cidade={cidade} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Linha({ lugar, cidade }: { lugar: Lugar & { jaTem: boolean; negocioId?: string }; cidade: string }) {
  const [rodando, iniciar] = useTransition();
  const [id, setId] = useState(lugar.negocioId ?? null);
  const [erro, setErro] = useState("");
  const boa = !temSiteProprio(lugar.site) && (lugar.nota ?? 0) >= 4.5 && ehCelular(lugar.telefone);
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3.5 sm:px-5">
      <div className="min-w-0 flex-1 basis-[260px]">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-medium [overflow-wrap:anywhere]">
          {lugar.nome}
          {boa && <span className="selo selo-ok">Boa chance</span>}
        </p>
        <p className="text-[13px] text-tinta-3 [overflow-wrap:anywhere]">{[lugar.categoria, lugar.endereco].filter(Boolean).join(" · ")}</p>
        <div className="mt-1">
          <Sinais lugar={lugar} comLink />
        </div>
        {erro && (
          <p role="alert" className="mt-1.5 text-[13px] text-erro">
            {erro}
          </p>
        )}
      </div>
      {id ? (
        <Link href={`/negocios/${id}`} className="btn btn-fantasma btn-sm">
          Na esteira, abrir ficha
        </Link>
      ) : lugar.jaTem ? (
        <span className="text-[13px] text-tinta-3">Já está na esteira</span>
      ) : (
        <button
          type="button"
          className="btn btn-linha btn-sm"
          disabled={rodando}
          aria-busy={rodando}
          onClick={() =>
            iniciar(async () => {
              setErro("");
              try {
                const r = await adicionarLugar(lugar, cidade);
                if (r?.ok) setId(String(r.dados?.id));
                else setErro(r?.mensagem || "Não entrou na esteira. Tente de novo.");
              } catch {
                setErro("Não entrou na esteira. Confira a internet e tente de novo.");
              }
            })
          }
        >
          Pôr na esteira
          <span className="sr-only"> {lugar.nome}</span>
        </button>
      )}
    </li>
  );
}
