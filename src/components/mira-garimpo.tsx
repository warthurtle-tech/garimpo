"use client";

import { CheckIcon, ChevronLeftIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { garimparAoRedor } from "@/acoes/operacao";
import { Caixinha, Opcoes, Varias } from "@/components/escolhas";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { tipoDoNegocio } from "@/lib/icones-negocio";
import { cn } from "@/lib/utils";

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
      <div className="flex h-14 shrink-0 items-center border-b px-2">
        <Button variant="ghost" size="sm" onClick={aoFechar} disabled={rodando}>
          <ChevronLeftIcon data-icon="inline-start" />
          Voltar
        </Button>
      </div>

      <div className="rolagem flex min-h-0 flex-1 flex-col gap-6 px-4 pt-5 pb-6 lg:px-5">
        <div>
          <h2 ref={titulo} tabIndex={-1} className="text-xl leading-7 outline-none">
            Buscar ao redor
          </h2>
          <p className="wrap-anywhere text-muted-foreground">
            O centro é {alvo.nome}.<span className="max-lg:hidden"> Clique em outro lugar no mapa para mudar.</span>
          </p>
        </div>

        <FieldGroup>
          <FieldSet disabled={rodando} className="min-w-0">
            <FieldLegend variant="label">Distância</FieldLegend>
            <Opcoes aria-label="Distância" opcoes={RAIOS.map((km) => ({ valor: String(km), rotulo: `${km} km` }))} valor={String(raioKm)} aoMudar={(v) => aoMudarRaio(Number(v))} desligada={rodando} className="tabular-nums" />
          </FieldSet>

          <FieldSet disabled={rodando} className="min-w-0 gap-3">
            <FieldLegend variant="label">O que procurar</FieldLegend>
            <Varias aria-label="O que procurar" opcoes={opcoes.map((t) => ({ valor: t, rotulo: t, desligada: cheio && !tipos.includes(t) }))} valor={tipos} aoMudar={(v) => setTipos(v.slice(0, MAX_TIPOS))} desligada={rodando} />
            {sugestoes.length > PRIMEIROS && (
              <Button variant="ghost" size="sm" onClick={() => setVerTodos((v) => !v)} className="-ml-2.5 self-start text-muted-foreground">
                {verTodos ? "Ver menos" : "Ver mais tipos"}
              </Button>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                incluir();
              }}
            >
              <InputGroup>
                <InputGroupInput value={novo} onChange={(e) => setNovo(e.target.value)} maxLength={100} placeholder="Outro tipo, ex.: vidraçaria" aria-label="Outro tipo de negócio" />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton type="submit" size="sm" disabled={normal(novo).length < 2 || cheio}>
                    Incluir
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </form>
            {cheio && <FieldDescription>No máximo {MAX_TIPOS} tipos por vez.</FieldDescription>}
          </FieldSet>

          <FieldSet disabled={rodando} className="min-w-0">
            <FieldLegend variant="label">Quantos de cada tipo</FieldLegend>
            <Opcoes aria-label="Quantos de cada tipo" opcoes={QUANTOS.map((q) => ({ valor: String(q), rotulo: `Até ${q}` }))} valor={String(quantos)} aoMudar={(v) => setQuantos(Number(v))} desligada={rodando} className="tabular-nums" />
            <Caixinha marcada={semSite} aoMudar={setSemSite} desligada={rodando}>
              Só quem não tem site
            </Caixinha>
          </FieldSet>
        </FieldGroup>

        {passos.length > 0 && (
          <div className="flex flex-col gap-2 border-t pt-4" aria-live="polite">
            {!rodando && feitos.length > 0 && (
              <p className="font-medium">
                {achados === 1 ? "1 lugar achado" : `${achados} lugares achados`}, {novos === 1 ? "1 novo" : `${novos} novos`}
              </p>
            )}
            <ol className="flex flex-col gap-2">
              {passos.map((p) => (
                <li key={p.termo} className="flex items-start gap-2.5">
                  <span className="grid h-5 w-4 shrink-0 place-items-center [&_svg]:size-4" aria-hidden>
                    {p.estado === "rodando" ? <Spinner role="presentation" className="text-muted-foreground" /> : p.estado === "ok" ? <CheckIcon className="text-success" /> : p.estado === "erro" ? <XIcon className="text-destructive" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <span className={cn(p.estado === "esperando" && "text-muted-foreground")}>{p.termo}</span>
                    {p.estado === "ok" && (
                      <span className="text-muted-foreground tabular-nums">
                        {" "}
                        {p.encontrados === 1 ? "1 lugar" : `${p.encontrados} lugares`}
                        {!!p.novos && `, ${p.novos === 1 ? "1 novo" : `${p.novos} novos`}`}
                      </span>
                    )}
                    {p.mensagem && <span className={cn("block", p.estado === "erro" ? "text-destructive" : "text-muted-foreground")}>{p.mensagem}</span>}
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

      <div className="flex shrink-0 flex-col gap-2 border-t px-4 py-3 lg:px-5">
        {rodando ? (
          <>
            <Button
              variant="outline"
              disabled={parando}
              onClick={() => {
                parar.current = true;
                setParando(true);
              }}
            >
              {parando ? "Parando depois deste" : "Parar depois deste tipo"}
            </Button>
            <p className="text-center text-muted-foreground">Cada tipo pode levar alguns minutos. Deixe esta tela aberta.</p>
          </>
        ) : (
          <Button onClick={buscar} disabled={!tipos.length}>
            {tipos.length ? `Buscar ${tipos.length === 1 && tipos[0].length <= 22 ? tipos[0] : tipos.length === 1 ? "1 tipo" : `${tipos.length} tipos`} em ${raioKm} km` : "Escolha o que procurar"}
          </Button>
        )}
      </div>
    </section>
  );
}
