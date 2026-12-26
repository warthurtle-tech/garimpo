"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { adicionarLugar, apagarBusca, marcarStatusNoMapa } from "@/acoes/operacao";
import { BotaoLink, Linhas, SeloEtapa, Vazio } from "@/components/blocos";
import { BotaoIcone } from "@/components/botao-icone";
import { BuscasFeitas, nomeBusca } from "@/components/buscas-feitas";
import { DoisTextos, Esperando } from "@/components/cliente";
import { DetalheLugar, type Marca } from "@/components/detalhe-lugar";
import { Escolha, Opcoes, Varias } from "@/components/escolhas";
import { Gaveta } from "@/components/gaveta";
import { Sinais } from "@/components/lugar";
import { boaChance, idLugar, MapaRastro, resolverEtapa, scoreOportunidade, statusTerritorial, temCelular, type AreaBusca, type LugarBusca, type PesoSite, type StatusOverride } from "@/components/mapa-rastro";
import { MiraGarimpo, type AlvoMira } from "@/components/mira-garimpo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { NOME_ETAPA, type Etapa } from "@/lib/etapas";
import type { BuscaResumo, Pista } from "@/lib/oportunidades";
import { temSiteProprio } from "@/lib/site";
import { semAcento } from "@/lib/texto";
import { cn } from "@/lib/utils";

/** Pontos no mapa ao mesmo tempo: acima disso o navegador sofre. A lista mostra tudo. */
const MAX_MAPA = 700;
const POR_VEZ = 50;

type Ordem = "chance" | "recentes" | "vistos";
type Situacao = "todos" | "fora" | "esteira";
export type LugarPista = LugarBusca & { pista: Pista };

const num = (n: number) => n.toLocaleString("pt-BR");
const contar = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;

/**
 * Tudo o que o Rastro já achou. À esquerda, a lista (que dá lugar aos detalhes do lugar escolhido ou à
 * busca ao redor dele); à direita, o mapa. No celular, um de cada vez.
 */
export function PainelOportunidades({ pistas, buscas: recebidas, total, cortado, pesoSite = "forte" }: { pistas: Pista[]; buscas: BuscaResumo[]; total: number; cortado: boolean; pesoSite?: PesoSite }) {
  // Voltou para a aba (ex.: buscou no Rastro em outra aba): puxa o que chegou de novo, no máximo a cada 15 s.
  const roteador = useRouter();
  useEffect(() => {
    let ultima = Date.now();
    const atualizar = () => {
      if (document.visibilityState !== "visible" || Date.now() - ultima < 15_000) return;
      ultima = Date.now();
      roteador.refresh();
    };
    document.addEventListener("visibilitychange", atualizar);
    window.addEventListener("focus", atualizar);
    return () => {
      document.removeEventListener("visibilitychange", atualizar);
      window.removeEventListener("focus", atualizar);
    };
  }, [roteador]);

  const [apagadas, setApagadas] = useState<Set<string>>(new Set());
  const buscas = useMemo(() => recebidas.filter((b) => !apagadas.has(b.id)), [recebidas, apagadas]);
  const buscaPorId = useMemo(() => new Map(buscas.map((b) => [b.id, b])), [buscas]);

  // O lugar aberto e a busca escolhida ficam no endereço: o "voltar" do celular fecha o lugar e o link pode ser guardado.
  const params = useSearchParams();
  const idAberto = params.get("l");
  const busca = buscaPorId.get(params.get("busca") ?? "") ?? null;
  const buscaId = busca?.id ?? null;
  const empilhou = useRef(false);
  function ir(mudar: { l?: string | null; busca?: string | null }) {
    const u = new URLSearchParams(window.location.search);
    const jaAberto = u.has("l");
    for (const [chave, valor] of Object.entries(mudar)) {
      if (valor) u.set(chave, valor);
      else u.delete(chave);
    }
    const url = `${window.location.pathname}${u.size ? `?${u}` : ""}`;
    if (mudar.l && !jaAberto) {
      window.history.pushState(null, "", url);
      empilhou.current = true;
    } else window.history.replaceState(null, "", url);
  }
  function fecharLugar() {
    if (empilhou.current) window.history.back();
    else ir({ l: null });
  }
  // Fechou (pelo botão ou pelo "voltar" do navegador): o foco volta para a linha de onde saiu.
  const abertoAntes = useRef<string | null>(null);
  useEffect(() => {
    if (!idAberto) {
      empilhou.current = false;
      const linha = abertoAntes.current && document.getElementById(`lugar-${abertoAntes.current}`);
      if (linha) {
        linha.focus({ preventScroll: true });
        linha.scrollIntoView({ block: "nearest" });
      }
    }
    abertoAntes.current = idAberto;
  }, [idAberto]);

  const [cidade, setCidade] = useState("todas");
  const [texto, setTexto] = useState("");
  const [situacao, setSituacao] = useState<Situacao>("todos");
  const [soBoas, setSoBoas] = useState(false);
  const [soSemSite, setSoSemSite] = useState(false);
  const [soCelular, setSoCelular] = useState(false);
  const [ordem, setOrdem] = useState<Ordem>("chance");
  const [quantos, setQuantos] = useState(POR_VEZ);

  const [destacadoId, setDestacadoId] = useState<string | null>(null);
  const [adicionados, setAdicionados] = useState<Record<string, string>>({});
  const [statusOverrides, setStatusOverrides] = useState<Record<string, StatusOverride>>({});
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  // Chegou lista nova do servidor: ela já traz o que foi feito aqui (e o que mudou em outra aba).
  const [pistasVistas, setPistasVistas] = useState(pistas);
  if (pistasVistas !== pistas) {
    setPistasVistas(pistas);
    setAdicionados({});
    setStatusOverrides({});
  }
  const [, iniciar] = useTransition();
  const avisar = (texto: string, ficha: string) => toast.add({ title: texto, type: "success", actionProps: { children: "Abrir ficha", onClick: () => roteador.push(`/negocios/${ficha}`) } });
  const avisarErro = (texto: string) => toast.add({ title: texto, type: "error" });
  /** Ação do servidor nunca derruba a página: erro vira aviso. */
  const falhou = (e: unknown) => avisarErro(e instanceof Error && e.message && !e.message.includes("NEXT_REDIRECT") ? `Não deu certo: ${e.message}` : "Não deu certo. Recarregue a página: pode ser que você precise entrar de novo.");

  // Celular: lista ou mapa. Escolher na lista abre os detalhes na tela toda; escolher no mapa, só um cartão por cima dele.
  const [vista, setVista] = useState<"lista" | "mapa">("lista");
  const [telaCheia, setTelaCheia] = useState(true);
  // O mapa só carrega quando vai aparecer (no celular, depois de tocar em Mapa).
  const [comMapa, setComMapa] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const ver = () => mq.matches && setComMapa(true);
    ver();
    mq.addEventListener("change", ver);
    return () => mq.removeEventListener("change", ver);
  }, []);

  // Área varrida por cada busca: centro dos lugares que ela achou e raio até o mais distante.
  const areas = useMemo<AreaBusca[]>(() => {
    const porBusca = new Map<string, [number, number][]>();
    for (const p of pistas) {
      if (p.latitude == null || p.longitude == null) continue;
      for (const b of p.buscas) {
        if (!porBusca.has(b)) porBusca.set(b, []);
        porBusca.get(b)!.push([p.longitude, p.latitude]);
      }
    }
    const metros = (a: [number, number], b: [number, number]) => {
      const r = Math.PI / 180;
      const x = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
      const y = (b[1] - a[1]) * r;
      return Math.sqrt(x * x + y * y) * 6_371_000;
    };
    return buscas
      .filter((b) => !buscaId || b.id === buscaId)
      .flatMap((b) => {
        const pts = porBusca.get(b.id);
        if (!pts?.length) return [];
        const centro: [number, number] = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
        const raioM = Math.max(300, Math.max(...pts.map((p) => metros(centro, p))) * 1.12);
        return [{ id: b.id, rotulo: `${b.termo} (${pts.length})`, centro, raioM }];
      });
  }, [pistas, buscas, buscaId]);

  const todos: LugarPista[] = useMemo(
    () =>
      pistas
        // Igual ao servidor: apagar a busca não apaga quem já está na esteira.
        .filter((p) => !!p.negocioId || !p.buscas.length || p.buscas.some((b) => !apagadas.has(b)))
        .map((p) => ({
          id: p.id,
          placeId: p.placeId,
          nome: p.nome,
          endereco: p.endereco,
          nota: p.nota,
          totalAvaliacoes: p.totalAvaliacoes,
          site: p.site,
          telefone: p.telefone,
          linkMaps: p.linkMaps,
          categoria: p.categoria,
          latitude: p.latitude,
          longitude: p.longitude,
          fontes: p.fontes,
          jaTem: !!p.negocioId,
          negocioId: p.negocioId ?? undefined,
          etapa: p.etapa,
          contatadoEm: p.contatadoEm,
          etapaEm: p.etapaEm,
          pista: p,
        })),
    [pistas, apagadas],
  );

  const cidades = useMemo(() => {
    const c = new Map<string, number>();
    for (const l of todos) if (l.pista.cidade) c.set(l.pista.cidade, (c.get(l.pista.cidade) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [todos]);

  const etapaDe = (l: LugarPista) => resolverEtapa(l, statusOverrides[idLugar(l)], adicionados[idLugar(l)]);
  const fichaDe = (l: LugarPista) => statusOverrides[idLugar(l)]?.negocioId || adicionados[idLugar(l)] || l.negocioId;
  const ehBoa = (l: LugarPista) => !etapaDe(l) && boaChance(l, pesoSite);

  const ordenados = useMemo(() => {
    const chave: Record<Ordem, (l: LugarPista) => number> = {
      chance: (l) => scoreOportunidade(l, pesoSite),
      recentes: (l) => new Date(l.pista.ultimaVez).getTime(),
      vistos: (l) => l.pista.vezes * 1000 + scoreOportunidade(l, pesoSite),
    };
    return [...todos].sort((a, b) => chave[ordem](b) - chave[ordem](a));
  }, [todos, ordem, pesoSite]);

  const passaram = useMemo(() => {
    const q = semAcento(texto.trim());
    return ordenados.filter((l) => {
      if (buscaId && !l.pista.buscas.includes(buscaId)) return false;
      if (cidade !== "todas" && l.pista.cidade !== cidade) return false;
      const fora = statusTerritorial(etapaDe(l)) === "virgem";
      if (situacao === "fora" && !fora) return false;
      if (situacao === "esteira" && fora) return false;
      if (soBoas && !ehBoa(l)) return false;
      if (soSemSite && temSiteProprio(l.site)) return false;
      if (soCelular && !temCelular(l.telefone)) return false;
      if (q && !semAcento(`${l.nome} ${l.categoria ?? ""} ${l.endereco ?? ""} ${l.telefone ?? ""}`).includes(q)) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordenados, buscaId, cidade, situacao, soBoas, soSemSite, soCelular, texto, statusOverrides, adicionados]);

  const aberto = useMemo(() => (idAberto ? (todos.find((l) => idLugar(l) === idAberto) ?? null) : null), [todos, idAberto]);
  // O lugar aberto fica na lista até ser fechado: mudou de etapa, e o "próximo" ainda sabe de onde partir.
  const filtrados = useMemo(() => {
    if (!aberto || passaram.includes(aberto)) return passaram;
    const dentro = new Set(passaram);
    return ordenados.filter((l) => l === aberto || dentro.has(l));
  }, [passaram, ordenados, aberto]);

  const comPosicao = useMemo(() => filtrados.filter((l) => l.latitude != null && l.longitude != null), [filtrados]);
  const noMapa = useMemo(() => comPosicao.slice(0, MAX_MAPA), [comPosicao]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const boas = useMemo(() => todos.filter(ehBoa).length, [todos, statusOverrides, adicionados]);

  // Filtro mudou: a lista volta a mostrar só o começo.
  const filtro = [texto, cidade, situacao, soBoas, soSemSite, soCelular, buscaId].join("|");
  const [filtroVisto, setFiltroVisto] = useState(filtro + ordem);
  if (filtroVisto !== filtro + ordem) {
    setFiltroVisto(filtro + ordem);
    setQuantos(POR_VEZ);
  }

  const posicao = aberto ? filtrados.findIndex((l) => idLugar(l) === idAberto) : -1;

  // Buscar ao redor: o centro é o lugar aberto; clicar em outro no mapa muda o centro (menos no meio da busca).
  const [mira, setMira] = useState<{ alvo: AlvoMira; raioKm: number; rodando: boolean } | null>(null);
  const alvoDe = (l: LugarPista): AlvoMira | null => (l.latitude != null && l.longitude != null ? { id: idLugar(l), nome: l.nome, categoria: l.categoria, lat: l.latitude, lng: l.longitude, cidade: l.pista.cidade } : null);
  const circulo = useMemo(() => (mira ? { centro: [mira.alvo.lng, mira.alvo.lat] as [number, number], raioKm: mira.raioKm } : null), [mira?.alvo, mira?.raioKm]); // eslint-disable-line react-hooks/exhaustive-deps
  const categoriasConhecidas = useMemo(() => pistas.map((p) => p.categoria), [pistas]);

  function abrir(id: string, cheia: boolean) {
    setTelaCheia(cheia);
    ir({ l: id });
  }
  function escolherNoMapa(id: string | null) {
    if (mira) {
      const l = id && !mira.rodando ? todos.find((x) => idLugar(x) === id) : null;
      const alvo = l && alvoDe(l);
      if (!alvo) return;
      setMira({ ...mira, alvo });
      ir({ l: id });
    } else if (id) abrir(id, false);
    else if (aberto) fecharLugar();
  }
  function verBusca(id: string | null) {
    setMira(null);
    setCidade("todas");
    ir({ busca: id, l: null });
  }

  const comFiltro = !!texto || cidade !== "todas" || situacao !== "todos" || soBoas || soSemSite || soCelular || !!buscaId;
  function limparFiltros() {
    setTexto("");
    setCidade("todas");
    setSituacao("todos");
    setSoBoas(false);
    setSoSemSite(false);
    setSoCelular(false);
    ir({ busca: null });
  }

  function porNaEsteira(l: LugarPista) {
    const id = idLugar(l);
    setOcupadoId(id);
    iniciar(async () => {
      try {
        const r = await adicionarLugar(semExtras(l), l.pista.cidade ?? "");
        if (!r?.ok || !r.dados?.id) return void avisarErro(r?.mensagem || "Não entrou na esteira. Tente de novo.");
        const ficha = String(r.dados.id);
        setAdicionados((a) => ({ ...a, [id]: ficha }));
        setStatusOverrides((s) => ({ ...s, [id]: { negocioId: ficha, etapa: String(r.dados?.etapa || "ENCONTRADO"), etapaEm: new Date().toISOString() } }));
        avisar(`${l.nome} está na esteira.`, ficha);
      } catch (e) {
        falhou(e);
      } finally {
        setOcupadoId((atual) => (atual === id ? null : atual));
      }
    });
  }

  function marcar(l: LugarPista, etapa: Marca) {
    const id = idLugar(l);
    setOcupadoId(id);
    iniciar(async () => {
      try {
        const r = await marcarStatusNoMapa(semExtras(l), l.pista.cidade ?? "", etapa, fichaDe(l));
        if (!r?.ok || !r.dados?.id) return void avisarErro(r?.mensagem || "Não deu para mudar a etapa. Tente de novo.");
        const ficha = String(r.dados.id);
        const nova = String(r.dados.etapa || etapa);
        setAdicionados((a) => ({ ...a, [id]: ficha }));
        setStatusOverrides((s) => ({
          ...s,
          [id]: {
            negocioId: ficha,
            etapa: nova,
            contatadoEm: (r.dados?.contatadoEm as string | null | undefined) ?? null,
            etapaEm: (r.dados?.etapaEm as string | null | undefined) ?? new Date().toISOString(),
          },
        }));
        avisar(`${l.nome} agora está em ${NOME_ETAPA[nova as Etapa] ?? nova}.`, ficha);
      } catch (e) {
        falhou(e);
      } finally {
        setOcupadoId((atual) => (atual === id ? null : atual));
      }
    });
  }

  function apagar(id: string) {
    setApagadas((a) => new Set(a).add(id));
    if (buscaId === id) ir({ busca: null });
    iniciar(async () => {
      try {
        const r = await apagarBusca(id);
        if (!r?.ok) throw new Error(r?.mensagem || "a busca não foi apagada");
        toast.add({ title: "Busca apagada.", type: "success" });
      } catch (e) {
        // Volta como estava: a tela não pode mostrar apagado o que o servidor não apagou.
        setApagadas((a) => {
          const n = new Set(a);
          n.delete(id);
          return n;
        });
        falhou(e);
      }
    });
  }

  const cobreTudo = !!mira || (!!aberto && telaCheia);
  const soMapa = vista === "mapa" && !cobreTudo;
  const textoLugar = (l: LugarPista) => [l.categoria, cidades.length > 1 ? l.pista.cidade : l.endereco].filter(Boolean).join(" · ");

  return (
    <div data-cheia className="flex h-full flex-col lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <section className={cn("relative flex min-h-0 flex-col bg-card lg:border-r", soMapa ? "max-lg:flex-none" : "flex-1")}>
        <div className="contents" inert={cobreTudo || undefined}>
          <header className="flex shrink-0 flex-col gap-3 px-4 pt-4 pb-3 lg:px-5 lg:pt-6">
            <div>
              <div className="flex items-center justify-between gap-3">
                <h1 className="text-2xl leading-9">Oportunidades</h1>
                <BotaoLink href="/rastro" size="sm">
                  Nova busca
                </BotaoLink>
              </div>
              <p className="text-muted-foreground">
                {contar(total, "lugar", "lugares")} em{" "}
                <Gaveta variant="link" className={TEXTO_QUE_ABRE} rotulo={contar(buscas.length, "busca", "buscas")} titulo="Buscas feitas" descricao="Escolha uma para ver só os lugares dela.">
                  <BuscasFeitas buscas={buscas} atual={buscaId} aoVer={verBusca} aoApagar={apagar} />
                </Gaveta>
              </p>
            </div>
            <Opcoes
              aria-label="Ver como"
              className="lg:hidden"
              opcoes={[
                { valor: "lista", rotulo: "Lista" },
                { valor: "mapa", rotulo: "Mapa" },
              ]}
              valor={vista}
              aoMudar={(v) => {
                if (v === "mapa") setComMapa(true);
                setVista(v);
              }}
            />
          </header>

          <div className={cn("flex min-h-0 flex-1 flex-col", soMapa && "max-lg:hidden")}>
            <div className="shrink-0 border-b px-4 pb-3 lg:px-5">
              <InputGroup>
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por nome, rua ou telefone" aria-label="Buscar nos lugares" enterKeyHint="search" />
              </InputGroup>
            </div>
            <div className="rolagem min-h-0 flex-1">
              <div className="flex flex-col gap-3 px-4 pt-3 lg:px-5">
                <div className="flex gap-2">
                  {cidades.length > 1 && (
                    <Escolha aria-label="Cidade" size="sm" className="min-w-0 flex-1" valor={cidade} aoMudar={setCidade} opcoes={[{ valor: "todas", rotulo: "Todas as cidades" }, ...cidades.map(([c, n]) => ({ valor: c, rotulo: `${c} (${n})` }))]} />
                  )}
                  <Escolha
                    aria-label="Situação"
                    size="sm"
                    className="min-w-0 flex-1"
                    valor={situacao}
                    aoMudar={setSituacao}
                    opcoes={[
                      { valor: "todos", rotulo: "Todos os lugares" },
                      { valor: "fora", rotulo: "Fora da esteira" },
                      { valor: "esteira", rotulo: "Na esteira" },
                    ]}
                  />
                </div>
                <Varias
                  aria-label="Filtros"
                  opcoes={[
                    { valor: "boas", rotulo: <>Boa chance <span className="font-normal tabular-nums opacity-70">{num(boas)}</span></>, titulo: "Sem site próprio, bem avaliado e com celular" },
                    { valor: "semSite", rotulo: "Sem site" },
                    { valor: "celular", rotulo: "Com celular" },
                  ]}
                  valor={[soBoas && "boas", soSemSite && "semSite", soCelular && "celular"].filter((v): v is Marcado => !!v)}
                  aoMudar={(v) => {
                    setSoBoas(v.includes("boas"));
                    setSoSemSite(v.includes("semSite"));
                    setSoCelular(v.includes("celular"));
                  }}
                />
                {busca && (
                  <Item variant="muted" size="xs" className="flex-nowrap">
                    <ItemContent className="wrap-anywhere">Só a busca: {nomeBusca(busca)}</ItemContent>
                    <ItemActions>
                      <BotaoIcone nome="Ver os lugares de todas as buscas" size="icon-sm" onClick={() => ir({ busca: null })}>
                        <XIcon />
                      </BotaoIcone>
                    </ItemActions>
                  </Item>
                )}
              </div>

              <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-muted-foreground lg:px-5">
                <p aria-live="polite" className="flex flex-wrap gap-x-2">
                  {comFiltro ? `${num(filtrados.length)} de ${num(todos.length)}` : contar(filtrados.length, "lugar", "lugares")}
                  {comFiltro && (
                    <Button variant="link" className={TEXTO_QUE_ABRE} onClick={limparFiltros}>
                      Limpar filtros
                    </Button>
                  )}
                </p>
                <Escolha
                  aria-label="Ordem"
                  size="sm"
                  className="w-auto"
                  valor={ordem}
                  aoMudar={setOrdem}
                  opcoes={[
                    { valor: "chance", rotulo: "Maior chance" },
                    { valor: "recentes", rotulo: "Vistos por último" },
                    { valor: "vistos", rotulo: "Em mais buscas" },
                  ]}
                />
              </div>

              {filtrados.length ? (
                <Linhas className="border-t">
                  {filtrados.slice(0, quantos).map((l) => {
                    const id = idLugar(l);
                    return (
                      <LinhaLugar
                        key={id}
                        id={id}
                        lugar={l}
                        texto={textoLugar(l)}
                        etapa={etapaDe(l)}
                        boa={ehBoa(l)}
                        destacado={destacadoId === id}
                        ocupado={ocupadoId === id}
                        aoDestacar={setDestacadoId}
                        aoAbrir={() => abrir(id, true)}
                        aoPor={() => porNaEsteira(l)}
                      />
                    );
                  })}
                </Linhas>
              ) : (
                <div className="border-t">
                  <Vazio dentro titulo="Nenhum lugar com esses filtros" />
                </div>
              )}
              {(filtrados.length > quantos || comPosicao.length < filtrados.length || comPosicao.length > MAX_MAPA || cortado) && (
                <div className="flex flex-col gap-3 border-t px-4 py-4 text-muted-foreground lg:px-5">
                  {filtrados.length > quantos && (
                    <Button variant="outline" className="text-foreground" onClick={() => setQuantos((q) => q + POR_VEZ)}>
                      Mostrar mais {num(Math.min(POR_VEZ, filtrados.length - quantos))}
                    </Button>
                  )}
                  {comPosicao.length < filtrados.length && <p>{contar(filtrados.length - comPosicao.length, "lugar veio sem posição e não aparece", "lugares vieram sem posição e não aparecem")} no mapa.</p>}
                  {comPosicao.length > MAX_MAPA && <p>O mapa mostra os {MAX_MAPA} primeiros desta lista. Filtre por cidade para ver os outros.</p>}
                  {cortado && (
                    <p>
                      Aqui estão os {num(pistas.length)} vistos por último, de {num(total)}.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {mira ? (
          <Cobre>
            <MiraGarimpo
              alvo={mira.alvo}
              raioKm={mira.raioKm}
              aoMudarRaio={(raioKm) => setMira((m) => m && { ...m, raioKm })}
              aoRodar={(rodando) => setMira((m) => m && { ...m, rodando })}
              aoFechar={() => setMira(null)}
              aoVerBusca={verBusca}
              categoriasConhecidas={categoriasConhecidas}
            />
          </Cobre>
        ) : (
          aberto && (
            <Cobre soNoMonitor={!telaCheia && vista === "mapa"}>
              <DetalheLugar
                lugar={aberto}
                etapa={etapaDe(aberto)}
                ficha={fichaDe(aberto)}
                boa={ehBoa(aberto)}
                ocupado={ocupadoId === idAberto}
                posicao={posicao}
                quantos={filtrados.length}
                aoVoltar={() => (telaCheia && vista === "mapa" ? setTelaCheia(false) : fecharLugar())}
                voltarPara={telaCheia && vista === "mapa" ? "Mapa" : "Lista"}
                aoAndar={(passo) => ir({ l: idLugar(filtrados[(posicao + passo + filtrados.length) % filtrados.length]) })}
                aoPor={() => porNaEsteira(aberto)}
                aoMarcar={(etapa) => marcar(aberto, etapa)}
                aoBuscarAoRedor={() => {
                  const alvo = alvoDe(aberto);
                  if (alvo) setMira({ alvo, raioKm: 10, rodando: false });
                }}
                buscas={aberto.pista.buscas.map((id) => buscaPorId.get(id)).filter((b): b is BuscaResumo => !!b)}
                aoVerBusca={verBusca}
              />
            </Cobre>
          )
        )}
      </section>

      <div role="region" aria-label="Mapa" className={cn("relative min-h-0 flex-1", !soMapa && "max-lg:hidden")}>
        {comMapa && (
          <MapaRastro
            lugares={noMapa}
            selecionadoId={aberto ? idAberto : null}
            destacadoId={destacadoId}
            adicionados={adicionados}
            statusOverrides={statusOverrides}
            aoSelecionar={escolherNoMapa}
            aoDestacar={setDestacadoId}
            areas={areas}
            pesoSite={pesoSite}
            mira={circulo}
            quadro={`${filtro}|${buscas[0]?.id ?? ""}`}
          />
        )}
        {/* Celular: o lugar tocado no mapa, sem cobrir o mapa todo */}
        {aberto && soMapa && (
          <Card size="sm" className="absolute inset-x-3 bottom-3 gap-3 shadow-lg lg:hidden">
            <CardHeader>
              <CardTitle className="line-clamp-2">{aberto.nome}</CardTitle>
              <CardDescription className="truncate">{textoLugar(aberto)}</CardDescription>
              <CardAction className="-mt-2 -mr-2">
                <BotaoIcone nome="Fechar" size="icon-sm" onClick={fecharLugar}>
                  <XIcon />
                </BotaoIcone>
              </CardAction>
            </CardHeader>
            <CardContent>
              <Sinais lugar={aberto} />
            </CardContent>
            <CardFooter className="gap-2 *:flex-1">
              <Button variant="outline" onClick={() => setTelaCheia(true)}>
                Ver detalhes
              </Button>
              {fichaDe(aberto) ? (
                <BotaoLink href={`/negocios/${fichaDe(aberto)}`}>Abrir ficha</BotaoLink>
              ) : (
                <Button onClick={() => porNaEsteira(aberto)} disabled={ocupadoId === idAberto} aria-busy={ocupadoId === idAberto}>
                  <DoisTextos um="Pôr na esteira" outro={<Esperando />} trocado={ocupadoId === idAberto} />
                </Button>
              )}
            </CardFooter>
          </Card>
        )}
      </div>
    </div>
  );
}

/** Botão no meio do texto: do tamanho da letra, com a área de toque maior que ele. */
const TEXTO_QUE_ABRE = "relative h-auto p-0 align-baseline font-normal after:absolute after:-inset-x-2 after:-inset-y-3 pointer-coarse:h-auto";

type Marcado = "boas" | "semSite" | "celular";

/** Ocupa o lugar da lista sem desmontá-la: ao voltar, ela está na mesma altura. */
function Cobre({ children, soNoMonitor = false }: { children: React.ReactNode; soNoMonitor?: boolean }) {
  return <div className={cn("absolute inset-0 flex flex-col bg-card", soNoMonitor && "max-lg:hidden")}>{children}</div>;
}

/** Tira os campos da tela antes de mandar para a ação do servidor. */
function semExtras(l: LugarPista) {
  const { pista: _p, jaTem: _j, negocioId: _n, etapa: _e, contatadoEm: _c, etapaEm: _m, id: _i, ...lugar } = l;
  return lugar;
}

function LinhaLugar({
  id,
  lugar,
  texto,
  etapa,
  boa,
  destacado,
  ocupado,
  aoDestacar,
  aoAbrir,
  aoPor,
}: {
  id: string;
  lugar: LugarPista;
  texto: string;
  etapa: string | null;
  boa: boolean;
  destacado: boolean;
  ocupado: boolean;
  aoDestacar: (id: string | null) => void;
  aoAbrir: () => void;
  aoPor: () => void;
}) {
  return (
    <Item variant="row" role="listitem" onMouseEnter={() => aoDestacar(id)} onMouseLeave={() => aoDestacar(null)} className={cn("relative py-3 hover:bg-muted", destacado && "bg-muted")}>
      <ItemContent>
        <div className="flex items-start justify-between gap-3">
          <button
            id={`lugar-${id}`}
            type="button"
            onClick={aoAbrir}
            className="min-w-0 text-left font-medium wrap-anywhere outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
          >
            {lugar.nome}
          </button>
          {etapa ? <SeloEtapa etapa={etapa} nome={NOME_ETAPA[etapa as Etapa] ?? etapa} /> : boa && <Badge variant="success">Boa chance</Badge>}
        </div>
        <ItemDescription className="truncate">{texto}</ItemDescription>
        <div className="mt-1 flex min-h-8 items-center justify-between gap-3">
          <Sinais lugar={lugar} />
          {!etapa && (
            <Button variant="outline" size="sm" onClick={aoPor} disabled={ocupado} aria-busy={ocupado} className="relative">
              <DoisTextos um="Pôr na esteira" outro={<Esperando />} trocado={ocupado} />
              <span className="sr-only"> {lugar.nome}</span>
            </Button>
          )}
        </div>
      </ItemContent>
    </Item>
  );
}
