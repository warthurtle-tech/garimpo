"use client";

import { useActionState, useEffect, useState, useTransition } from "react";

import { adicionarLugar, buscarNoRastro, type ResultadoBusca } from "@/acoes/operacao";
import { Aviso, BotaoLink, Caixa, Campo, Linhas } from "@/components/blocos";
import { CampoCidade } from "@/components/campo-cidade";
import { DoisTextos, Esperando } from "@/components/cliente";
import { Caixinha, Escolha, Opcoes } from "@/components/escolhas";
import { juntar, LinhaFontes, nomeFonte } from "@/components/fontes-rastro";
import { ehCelular, Sinais } from "@/components/lugar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import type { Lugar } from "@/lib/rastro";
import { temSiteProprio } from "@/lib/site";

const SUGESTOES = ["barbearia", "clínica de estética", "pet shop", "dentista", "advogado", "nutricionista", "academia", "restaurante"];

type Modo = "tipo" | "nome";
const MODOS: { valor: Modo; rotulo: string }[] = [
  { valor: "tipo", rotulo: "Vários de um tipo" },
  { valor: "nome", rotulo: "Um pelo nome" },
];

export function BuscaRastro({ fontes }: { fontes: string[] }) {
  const [estado, buscar, buscando] = useActionState(buscarNoRastro, null);
  const [modo, setModo] = useState<Modo>("tipo");
  const [cidade, setCidade] = useState("");
  const [termo, setTermo] = useState("");
  const [limite, setLimite] = useState("5");
  const [semSite, setSemSite] = useState(false);
  const porTipo = modo === "tipo";

  return (
    <>
      <form action={buscar}>
        <input type="hidden" name="semSite" value={semSite && porTipo ? "1" : "0"} />
        <Card>
          <CardContent>
            <Opcoes name="modo" opcoes={MODOS} valor={modo} aoMudar={setModo} aria-label="Tipo de busca" />
            <div className="grid gap-x-3 gap-y-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-end">
              <Campo rotulo={porTipo ? "O que procurar" : "Nome do negócio"}>
                <Input
                  name="termo"
                  required
                  minLength={2}
                  value={termo}
                  onChange={(e) => setTermo(e.target.value)}
                  placeholder={porTipo ? "Ex.: barbearia" : "Ex.: Barbearia do Zé"}
                  enterKeyHint="search"
                />
              </Campo>
              <Campo rotulo="Cidade">
                <CampoCidade valor={cidade} aoMudar={setCidade} required placeholder="Ex.: Passo Fundo, RS" />
              </Campo>
              <Button type="submit" disabled={buscando || !fontes.length} className="px-6">
                Buscar
              </Button>
            </div>
            {porTipo && !termo && !estado && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sugestões">
                {SUGESTOES.map((s) => (
                  <Button key={s} variant="secondary" size="sm" onClick={() => setTermo(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            )}
          </CardContent>
          <CardFooter className="flex-wrap gap-x-6 gap-y-3 border-t">
            {porTipo && (
              <>
                <Field orientation="horizontal" className="w-auto">
                  <FieldLabel htmlFor="limite" className="font-normal">
                    Trazer até
                  </FieldLabel>
                  <Escolha id="limite" name="limite" valor={limite} aoMudar={setLimite} size="sm" className="w-auto" opcoes={["3", "5", "10", "20"].map((n) => ({ valor: n, rotulo: `${n} lugares` }))} />
                </Field>
                <Caixinha marcada={semSite} aoMudar={setSemSite} className="w-auto">
                  Só quem não tem site
                </Caixinha>
              </>
            )}
            {fontes.length > 0 && <LinhaFontes ligadas={fontes} />}
          </CardFooter>
        </Card>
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
    <Card className="mt-5 py-0">
      <Item variant="row">
        <ItemMedia variant="icon">
          <Spinner aria-hidden role="presentation" />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>
            Procurando {termo} em {cidade}
          </ItemTitle>
          <ItemDescription>{demora ? "O Google Maps pode levar até 3 minutos. Deixe esta tela aberta." : "Costuma levar poucos segundos."}</ItemDescription>
        </ItemContent>
        <ItemActions className="text-muted-foreground tabular-nums" aria-hidden>
          {s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`}
        </ItemActions>
      </Item>
    </Card>
  );
}

function Achados({ estado, cidade }: { estado: NonNullable<ResultadoBusca>; cidade: string }) {
  const lugares = estado.lugares ?? [];
  const semSite = lugares.filter((l) => !temSiteProprio(l.site)).length;
  const emOportunidades = estado.buscaId ? `/oportunidades?busca=${estado.buscaId}` : "/oportunidades";
  const jaTinha = (estado.total ?? 0) - (estado.novos ?? 0);
  return (
    <div className="mt-5 flex flex-col gap-3">
      {estado.mensagem && <Aviso tipo={estado.ok ? "alerta" : "erro"}>{estado.mensagem}</Aviso>}
      {!!estado.avisos?.length && (
        <Aviso tipo="alerta">
          {estado.avisos.map((a) => (
            <p key={a} className="wrap-anywhere">
              {a}
            </p>
          ))}
        </Aviso>
      )}
      {lugares.length > 0 && (
        <Caixa
          rente
          titulo={`${lugares.length === 1 ? "1 lugar" : `${lugares.length} lugares`}, ${semSite === lugares.length ? "nenhum com site próprio" : `${semSite} sem site próprio`}`}
          sub={
            !!estado.total && (
              <>
                {estado.novos ? `${estado.novos} ${estado.novos === 1 ? "novo" : "novos"} em Oportunidades` : "Nenhum novo em Oportunidades"}
                {jaTinha > 0 && `, ${jaTinha} já ${jaTinha === 1 ? "estava" : "estavam"} lá`}
                {!!estado.fontes?.length && `. Achados em ${juntar(estado.fontes.map(nomeFonte))}`}
              </>
            )
          }
          acoes={
            <BotaoLink href={emOportunidades} variant="outline" size="sm">
              Ver no mapa
            </BotaoLink>
          }
        >
          <Linhas>
            {lugares.map((l) => (
              <LinhaLugar key={l.placeId ?? l.nome} lugar={l} cidade={cidade} />
            ))}
          </Linhas>
        </Caixa>
      )}
    </div>
  );
}

function LinhaLugar({ lugar, cidade }: { lugar: Lugar & { jaTem: boolean; negocioId?: string }; cidade: string }) {
  const [rodando, iniciar] = useTransition();
  const [id, setId] = useState(lugar.negocioId ?? null);
  const [erro, setErro] = useState("");
  const boa = !temSiteProprio(lugar.site) && (lugar.nota ?? 0) >= 4.5 && ehCelular(lugar.telefone);

  const por = () =>
    iniciar(async () => {
      setErro("");
      try {
        const r = await adicionarLugar(lugar, cidade);
        if (r?.ok) setId(String(r.dados?.id));
        else setErro(r?.mensagem || "Não entrou na esteira. Tente de novo.");
      } catch {
        setErro("Não entrou na esteira. Confira a internet e tente de novo.");
      }
    });

  return (
    <Item variant="row" role="listitem" className="flex-wrap">
      <ItemContent className="basis-65 gap-1">
        <ItemTitle>
          {lugar.nome}
          {boa && <Badge variant="success">Boa chance</Badge>}
        </ItemTitle>
        <ItemDescription>{[lugar.categoria, lugar.endereco].filter(Boolean).join(" · ")}</ItemDescription>
        <Sinais lugar={lugar} comLink />
        {erro && <FieldError>{erro}</FieldError>}
      </ItemContent>
      <ItemActions>
        {id ? (
          <BotaoLink href={`/negocios/${id}`} variant="ghost" size="sm">
            Na esteira, abrir ficha
          </BotaoLink>
        ) : lugar.jaTem ? (
          <span className="text-muted-foreground">Já está na esteira</span>
        ) : (
          <Button variant="outline" size="sm" disabled={rodando} aria-busy={rodando} onClick={por}>
            <DoisTextos um="Pôr na esteira" outro={<Esperando />} trocado={rodando} />
            <span className="sr-only"> {lugar.nome}</span>
          </Button>
        )}
      </ItemActions>
    </Item>
  );
}
