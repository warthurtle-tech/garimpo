"use client";

import { Check, ChevronLeft, LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { garimparAoRedor } from "@/acoes/operacao";
import { tipoDoNegocio } from "@/lib/icones-negocio";

export type AlvoMira = { id: string; nome: string; categoria: string | null; lat: number; lng: number; cidade: string | null };

/** Termo de busca de cada tipo de negócio (o que se digitaria no Maps). */
const TERMO_DO_TIPO: Record<string, string> = {
  odonto: "dentista",
  farmacia: "farmácia",
  saude: "clínica",
  barbearia: "barbearia",
  beleza: "salão de beleza",
  pet: "pet shop",
  academia: "academia",
  pizzaria: "pizzaria",
  lanchonete: "hamburgueria",
  cafe: "cafeteria",
  padaria: "padaria",
  sorvete: "açaí",
  bar: "bar",
  restaurante: "restaurante",
  mercado: "mercado",
  lavajato: "lava-jato",
  auto: "oficina mecânica",
  construcao: "material de construção",
  moda: "loja de roupas",
  otica: "ótica",
  joias: "joalheria",
  flores: "floricultura",
  creche: "escola infantil",
  escola: "escola de idiomas",
  hotel: "pousada",
  advocacia: "advogado",
  contabilidade: "contabilidade",
  imobiliaria: "imobiliária",
  foto: "fotógrafo",
  grafica: "gráfica",
  eletronicos: "assistência técnica de celular",
  moveis: "móveis planejados",
  eventos: "buffet",
  escritorio: "agência de marketing",
};

const RAIOS = [5, 10, 20, 50] as const;
const QUANTOS = [10, 20, 40] as const;
const MAX_TIPOS = 8;
const PRIMEIROS = 8;

type Passo = { termo: string; estado: "esperando" | "rodando" | "ok" | "erro"; encontrados?: number; novos?: number; buscaId?: string; mensagem?: string };

const normal = (s: string) => s.trim().toLowerCase();

/**
 * Buscar ao redor: o lugar escolhido vira o centro e o Rastro procura no raio em volta dele os tipos
 * de negócio marcados. Um tipo por vez, com o andamento na tela.
 */
export function MiraGarimpo({
  alvo,
  raioKm,
  aoMudarRaio,
  aoFechar,
  aoVerBusca,
  aoRodar,
  categoriasConhecidas,
}: {
  alvo: AlvoMira;
  raioKm: number;
  aoMudarRaio: (km: number) => void;
  aoFechar: () => void;
  aoVerBusca: (buscaId: string) => void;
  aoRodar: (rodando: boolean) => void;
  /** Categorias dos lugares já achados: viram as primeiras sugestões. */
  categoriasConhecidas: (string | null)[];
}) {
  const router = useRouter();
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus({ preventScroll: true });
  }, []);
  const termoAlvo = normal(alvo.categoria || TERMO_DO_TIPO[tipoDoNegocio(alvo.categoria, alvo.nome).id] || "");

  // Sugestões: primeiro os tipos que você mais busca, depois o resto do catálogo.
  const sugestoes = useMemo(() => {
    const conta = new Map<string, number>();
    for (const c of categoriasConhecidas) {
      const id = tipoDoNegocio(c, null).id;
      if (TERMO_DO_TIPO[id]) conta.set(id, (conta.get(id) ?? 0) + 1);
    }
    const ids = Object.keys(TERMO_DO_TIPO).sort((a, b) => (conta.get(b) ?? 0) - (conta.get(a) ?? 0));
    return ids.map((id) => TERMO_DO_TIPO[id]).filter((t) => t !== termoAlvo);
  }, [categoriasConhecidas, termoAlvo]);

  const [tipos, setTipos] = useState<string[]>(() => (termoAlvo ? [termoAlvo] : []));
  const [ultimoAlvo, setUltimoAlvo] = useState(alvo.id);
  const [verTodos, setVerTodos] = useState(false);
  const [novo, setNovo] = useState("");
  const [quantos, setQuantos] = useState<number>(20);
  const [semSite, setSemSite] = useState(false);
  const [passos, setPassos] = useState<Passo[]>([]);
  const [rodando, setRodando] = useState(false);
  const [parando, setParando] = useState(false);
  const parar = useRef(false);

  // Mudou o centro (clique em outro lugar do mapa): o tipo marcado passa a ser o dele.
  if (alvo.id !== ultimoAlvo) {
    setUltimoAlvo(alvo.id);
    if (!rodando) {
      setTipos(termoAlvo ? [termoAlvo] : []);
      setPassos([]);
    }
  }

  const alternar = (t: string) => setTipos((n) => (n.includes(t) ? n.filter((x) => x !== t) : [...n, t].slice(0, MAX_TIPOS)));
  const incluir = () => {
    const termos = novo
      .split(",")
      .map(normal)
      .filter((t) => t.length >= 2);
    if (!termos.length) return;
    setTipos((n) => [...n, ...termos.filter((t) => !n.includes(t))].slice(0, MAX_TIPOS));
    setNovo("");
  };

  async function buscar() {
    if (!tipos.length || rodando) return;
    parar.current = false;
    setParando(false);
    setRodando(true);
    aoRodar(true);
    const lista: Passo[] = tipos.map((termo) => ({ termo, estado: "esperando" }));
    setPassos(lista);
    for (let i = 0; i < lista.length; i++) {
      if (parar.current) break;
      setPassos((p) => p.map((x, j) => (j === i ? { ...x, estado: "rodando" } : x)));
      let r: Awaited<ReturnType<typeof garimparAoRedor>>;
      try {
        r = await garimparAoRedor({ termo: lista[i].termo, lat: alvo.lat, lng: alvo.lng, raioKm, limite: quantos, semSite, cidade: alvo.cidade ?? "", origem: alvo.nome });
      } catch (e) {
        r = { ok: false, mensagem: e instanceof Error && !e.message.includes("NEXT_REDIRECT") ? e.message : "Recarregue a página: pode ser que você precise entrar de novo." };
      }
      setPassos((p) =>
        p.map((x, j) =>
          j === i
            ? r.ok
              ? { ...x, estado: "ok", encontrados: r.encontrados ?? 0, novos: r.novos ?? 0, buscaId: r.buscaId, mensagem: r.avisos?.join(". ") || undefined }
              : { ...x, estado: "erro", mensagem: r.mensagem }
            : x,
        ),
      );
    }
    setRodando(false);
    aoRodar(false);
    router.refresh();
  }

  const feitos = passos.filter((p) => p.estado === "ok");
  const achados = feitos.reduce((s, p) => s + (p.encontrados ?? 0), 0);
  const novos = feitos.reduce((s, p) => s + (p.novos ?? 0), 0);
  // O do lugar e os marcados por você ficam sempre à vista.
  const opcoes = [...new Set([...(termoAlvo ? [termoAlvo] : []), ...tipos, ...(verTodos ? sugestoes : sugestoes.slice(0, PRIMEIROS))])];
  const cheio = tipos.length >= MAX_TIPOS;

  return (
    <section aria-label="Buscar ao redor" className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center border-b border-linha px-2">
        <button type="button" onClick={aoFechar} disabled={rodando} className="btn btn-fantasma btn-sm">
          <ChevronLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden /> Voltar
        </button>
      </div>

      <div className="rolagem min-h-0 flex-1 px-4 pb-6 pt-5 lg:px-5">
        <h2 ref={titulo} tabIndex={-1} className="text-[20px] leading-7 outline-none">
          Buscar ao redor
        </h2>
        <p className="text-[14px] text-tinta-3 [overflow-wrap:anywhere]">
          O centro é {alvo.nome}.<span className="hidden lg:inline"> Clique em outro lugar no mapa para mudar.</span>
        </p>

        <fieldset disabled={rodando} className="mt-6 min-w-0">
          <legend className="mb-2 text-[14px] font-medium">Distância</legend>
          <div className="segmento">
            {RAIOS.map((km) => (
              <label key={km} className="num">
                <input type="radio" name="raio" checked={raioKm === km} onChange={() => aoMudarRaio(km)} className="sr-only" />
                {km} km
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={rodando} className="mt-6 min-w-0">
          <legend className="mb-2 text-[14px] font-medium">
            O que procurar <span className="num font-normal text-tinta-3">{cheio ? `(no máximo ${MAX_TIPOS})` : ""}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {opcoes.map((t) => {
              const marcado = tipos.includes(t);
              return (
                <label key={t} className="chip">
                  <input type="checkbox" checked={marcado} disabled={!marcado && cheio} onChange={() => alternar(t)} className="sr-only" />
                  {t}
                </label>
              );
            })}
            {sugestoes.length > PRIMEIROS && (
              <button type="button" onClick={() => setVerTodos((v) => !v)} className="btn btn-fantasma btn-sm">
                {verTodos ? "Ver menos" : "Ver mais tipos"}
              </button>
            )}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              incluir();
            }}
          >
            <input value={novo} onChange={(e) => setNovo(e.target.value)} maxLength={100} placeholder="Outro tipo, ex.: vidraçaria" aria-label="Outro tipo de negócio" className="campo min-w-0 flex-1" />
            <button type="submit" className="btn btn-linha h-10 pointer-coarse:h-11" disabled={normal(novo).length < 2 || cheio}>
              Incluir
            </button>
          </form>
        </fieldset>

        <fieldset disabled={rodando} className="mt-6 min-w-0 space-y-3 text-[14px]">
          <label className="flex items-center gap-2">
            Trazer até
            <select value={quantos} onChange={(e) => setQuantos(Number(e.target.value))} className="campo campo-sm w-auto">
              {QUANTOS.map((q) => (
                <option key={q} value={q}>
                  {q} de cada tipo
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-8 w-fit cursor-pointer items-center gap-2">
            <input type="checkbox" checked={semSite} onChange={(e) => setSemSite(e.target.checked)} className="caixinha" />
            Só quem não tem site
          </label>
        </fieldset>

        {passos.length > 0 && (
          <div className="mt-6 border-t border-linha pt-4" aria-live="polite">
            {!rodando && feitos.length > 0 && (
              <p className="mb-2 text-[14px] font-medium">
                {achados === 1 ? "1 lugar achado" : `${achados} lugares achados`}, {novos === 1 ? "1 novo" : `${novos} novos`}
              </p>
            )}
            <ol className="space-y-2 text-[14px]">
              {passos.map((p) => (
                <li key={p.termo} className="flex items-start gap-2.5">
                  <span className="grid h-5 w-4 shrink-0 place-items-center">
                    {p.estado === "rodando" ? (
                      <LoaderCircle className="h-4 w-4 animate-spin text-tinta-3" strokeWidth={1.8} aria-hidden />
                    ) : p.estado === "ok" ? (
                      <Check className="h-4 w-4 text-ok" strokeWidth={2} aria-hidden />
                    ) : p.estado === "erro" ? (
                      <X className="h-4 w-4 text-erro" strokeWidth={2} aria-hidden />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className={p.estado === "esperando" ? "text-tinta-3" : ""}>{p.termo}</span>
                    {p.estado === "ok" && (
                      <span className="num text-tinta-3">
                        {" "}
                        {p.encontrados === 1 ? "1 lugar" : `${p.encontrados} lugares`}
                        {!!p.novos && `, ${p.novos === 1 ? "1 novo" : `${p.novos} novos`}`}
                      </span>
                    )}
                    {p.mensagem && <span className={`block text-[13px] ${p.estado === "erro" ? "text-erro" : "text-tinta-3"}`}>{p.mensagem}</span>}
                  </span>
                  {p.buscaId && !rodando && (
                    <button type="button" className="link shrink-0" onClick={() => aoVerBusca(p.buscaId!)}>
                      Ver<span className="sr-only"> os lugares de {p.termo}</span>
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-linha px-4 py-3 lg:px-5">
        {rodando ? (
          <>
            <button
              type="button"
              className="btn btn-linha w-full"
              disabled={parando}
              onClick={() => {
                parar.current = true;
                setParando(true);
              }}
            >
              {parando ? "Parando depois deste" : "Parar depois deste tipo"}
            </button>
            <p className="mt-2 text-center text-[13px] text-tinta-3">Cada tipo pode levar alguns minutos. Deixe esta tela aberta.</p>
          </>
        ) : (
          <button type="button" className="btn btn-acao w-full" onClick={buscar} disabled={!tipos.length}>
            {tipos.length ? `Buscar ${tipos.length === 1 && tipos[0].length <= 22 ? tipos[0] : tipos.length === 1 ? "1 tipo" : `${tipos.length} tipos`} em ${raioKm} km` : "Escolha o que procurar"}
          </button>
        )}
      </div>
    </section>
  );
}
