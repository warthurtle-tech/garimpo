import type { ReactNode } from "react";

import { restaurarPrecos, salvarPrecosAcao } from "@/acoes/travas";
import { Abas } from "@/components/abas";
import { Aviso, Barras, BotaoLink, Cabecalho, Caixa, Linha, Linhas, Numeros, quando, Vazio } from "@/components/blocos";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Codigo } from "@/components/codigo";
import { Expansivel } from "@/components/gaveta";
import { GraficoDias } from "@/components/grafico-dias";
import { CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { GRUPOS } from "@/lib/catalogo";
import { enderecoPublico } from "@/lib/config";
import { lerPrecos, resumoCustos, type Periodo } from "@/lib/custos";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Custos" };

const PERIODOS: { id: Periodo; nome: string }[] = [
  { id: "hoje", nome: "Hoje" },
  { id: "7d", nome: "7 dias" },
  { id: "30d", nome: "30 dias" },
  { id: "mes", nome: "Este mês" },
];

const inteiro = (n: number) => Math.round(n).toLocaleString("pt-BR");
const compacto = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : n >= 10_000 ? `${inteiro(n / 1000)} mil` : inteiro(n));
const dinheiro = (n: number) => (n > 0 && n < 0.01 ? "menos de R$ 0,01" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const contar = (n: number, um: string, varios: string) => `${inteiro(n)} ${n === 1 ? um : varios}`;
/** "Gemini (Google)" a partir do código guardado no gasto. O mesmo serviço pode ter um nome em cada grupo. */
const servico = (id: string, grupo?: string) => [...GRUPOS].sort((a, b) => Number(b.id === grupo) - Number(a.id === grupo)).flatMap((g) => g.provedores).find((p) => p.id === id)?.nome ?? id;
/** "elevenlabs:eleven_flash_v2_5" vira "ElevenLabs, flash v2.5". */
const nomeVoz = (chave: string) => {
  const [quem, modelo] = chave.split(":");
  return [servico(quem!, "voz"), modelo?.replace(/^eleven_/, "").replace(/_(\d)$/, ".$1").replace(/_/g, " ")].filter(Boolean).join(", ");
};

export default async function Custos({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await exigirUsuario();
  const { p } = await searchParams;
  const periodo = (PERIODOS.some((x) => x.id === p) ? p : "30d") as Periodo;
  const [r, precos, base] = await Promise.all([resumoCustos(periodo), lerPrecos(), enderecoPublico()]);
  const reais = (usd: number) => usd * r.dolar;
  const modelos = Object.entries(precos.ia);
  const pedido = `Ao terminar cada rodada, reporte o seu gasto com POST ${base}/api/v1/custos (Authorization: Bearer <SUA CHAVE gar_>), corpo JSON: { "modelo": "<modelo que você usou>", "tokensEntrada": <n>, "tokensSaida": <n>, "custoUsd": <se souber>, "negocioId": "<se a rodada foi de um negócio>", "descricao": "<o que fez>" }.`;

  return (
    <>
      <Cabecalho
        titulo="Custos"
        sub="O que a inteligência artificial, os áudios e os sites gastaram."
        acoes={
          <Abas nome="Período" atual={periodo} itens={PERIODOS.map((x) => ({ id: x.id, href: x.id === "30d" ? "/custos" : `/custos?p=${x.id}`, rotulo: x.nome }))} />
        }
      />

      {r.semPreco > 0 && (
        <Aviso tipo="alerta" className="mb-5">
          {r.semPreco === 1 ? "1 uso entrou como R$ 0" : `${inteiro(r.semPreco)} usos entraram como R$ 0`} porque o modelo não está na tabela de preços.{" "}
          <a href="#precos">
            Cadastrar o preço
          </a>
        </Aviso>
      )}

      {r.total.chamadas === 0 ? (
        <div className="mb-5">
          <Vazio titulo="Nenhum gasto neste período" texto="Cada resposta da IA, áudio e site feito aparece aqui com o valor." />
        </div>
      ) : (
        <>
          <Numeros
            className="mb-5"
            itens={[
              { rotulo: "Gasto no período", valor: dinheiro(r.total.reais), apoio: contar(r.total.chamadas, "uso", "usos") },
              { rotulo: "Por resposta recebida", valor: r.porResposta === null ? "Sem respostas" : dinheiro(r.porResposta), apoio: r.respostas ? contar(r.respostas, "resposta", "respostas") : undefined },
              { rotulo: "Por venda fechada", valor: r.porFechado === null ? "Sem vendas" : dinheiro(r.porFechado), apoio: r.fechados ? contar(r.fechados, "venda", "vendas") : undefined },
            ]}
          />

          {r.dias.length > 1 && (
            <Caixa titulo="Gasto por dia (R$)" className="mb-5">
              <GraficoDias
                dias={r.dias.map((d) => ({
                  dia: d.dia,
                  total: reais(d.total),
                  partes: [
                    { nome: "Textos", valor: reais(d.ia) },
                    { nome: "Áudios", valor: reais(d.audio) },
                    { nome: "Programas de fora", valor: reais(d.externo) },
                  ].filter((x) => x.valor > 0),
                }))}
              />
            </Caixa>
          )}

          <div className="mb-5 grid items-start gap-5 lg:grid-cols-2">
            <Caixa titulo="No que gastou">
              {r.porTipo.length ? (
                <Barras itens={r.porTipo.map((x) => ({ chave: x.tipo, nome: x.nome, dica: contar(x.chamadas, "uso", "usos"), valor: dinheiro(reais(x.usd)), tamanho: x.usd }))} />
              ) : (
                <p className="text-muted-foreground">Nenhum gasto no período.</p>
              )}
            </Caixa>
            <Caixa titulo="Com quem gastou mais" rente>
              {r.porNegocio.length ? (
                <Linhas>
                  {r.porNegocio.slice(0, 8).map((x) => {
                    const apagado = x.nome === "(apagado)";
                    return (
                      <Linha key={x.id} curta className="min-h-11 py-2" titulo={<span className={apagado ? "text-muted-foreground" : undefined}>{apagado ? "Negócio apagado" : x.nome}</span>} href={apagado ? undefined : `/conversas?n=${x.id}`}>
                        <Valor>{dinheiro(reais(x.usd))}</Valor>
                      </Linha>
                    );
                  })}
                </Linhas>
              ) : (
                <CardContent className="py-5 text-muted-foreground">Nenhuma conversa com gasto no período.</CardContent>
              )}
            </Caixa>
          </div>
        </>
      )}

      <div className="flex flex-col gap-3">
        {r.porModelo.length > 0 && (
          <Expansivel titulo="Serviços usados" resumo={[...new Set(r.porModelo.map((x) => servico(x.provedor, x.grupo)))].join(", ")} acao="Ver">
            <Linhas className="-mx-4 -mt-2 -mb-5 w-auto border-t sm:-mx-5">
              {r.porModelo.map((x) => (
                <Linha
                  key={`${x.grupo}-${x.provedor}-${x.modelo}`}
                  titulo={x.modelo || servico(x.provedor, x.grupo)}
                  texto={[
                    x.modelo && servico(x.provedor, x.grupo),
                    contar(x.chamadas, "uso", "usos"),
                    x.tokensEntrada + x.tokensSaida > 0 && `${compacto(x.tokensEntrada)} tokens lidos e ${compacto(x.tokensSaida)} escritos`,
                    x.segundos > 0 && `${(x.segundos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} min de áudio`,
                    !x.segundos && x.caracteres > 0 && `${compacto(x.caracteres)} letras faladas`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                >
                  <Valor>{x.usd === 0 && x.provedor === "local" ? "Grátis" : dinheiro(reais(x.usd))}</Valor>
                </Linha>
              ))}
            </Linhas>
          </Expansivel>
        )}

        {r.agentes.length > 0 && (
          <Expansivel titulo="Programas de fora" resumo="Quem usa o Garimpo com uma chave de acesso" acao="Ver">
            <Linhas className="-mx-4 -mt-2 w-auto border-y sm:-mx-5">
              {r.agentes.map((a) => (
                <Linha
                  key={a.id}
                  titulo={a.nome}
                  texto={[a.chamadasApi ? contar(a.chamadasApi, "uso", "usos") : "Nunca usado", a.ultimoUsoEm ? `último ${quando(a.ultimoUsoEm)}` : null, !a.ativa && "chave desligada"].filter(Boolean).join(", ")}
                >
                  <Valor>{a.reportes ? dinheiro(reais(a.usd)) : "Custo não informado"}</Valor>
                </Linha>
              ))}
            </Linhas>
            <p className="mt-4">Esses programas gastam na conta de quem os usa. Para o valor aparecer aqui, cole este pedido nas instruções do programa:</p>
            <Codigo quebra className="mt-3 max-h-40 overflow-y-auto">
              {pedido}
            </Codigo>
            <div className="mt-3 flex flex-wrap gap-2">
              <Copiar texto={pedido} rotulo="Copiar pedido" />
              <BotaoLink href="/chaves" variant="ghost" size="sm">
                Ver chaves de acesso
              </BotaoLink>
            </div>
          </Expansivel>
        )}

        <Expansivel ancora="precos" titulo="Tabela de preços" resumo={`Dólar a ${dinheiro(precos.dolar)}, ${contar(modelos.length, "modelo", "modelos")}`}>
          <Form acao={salvarPrecosAcao} className="gap-6">
            <p className="max-w-[68ch] text-muted-foreground">O Garimpo calcula os gastos com estes preços, em dólar. Conferidos em 30/11/2026: se um serviço mudar o preço, atualize aqui.</p>
            <Preco nome="Dólar em reais" campo="dolar" valor={precos.dolar.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} className="sm:w-75" />
            <TabelaPrecos titulo="Modelos de texto" unidade="Dólares por 1 milhão de tokens">
              <div aria-hidden className="grid grid-cols-[minmax(0,1fr)_76px_76px] gap-2 text-muted-foreground sm:grid-cols-[minmax(0,1fr)_110px_110px]">
                <span>Modelo</span>
                <span>Lidos</span>
                <span>Escritos</span>
              </div>
              {[...modelos.map(([m, x]) => ({ m, entrada: String(x.entrada), saida: String(x.saida) })), { m: "", entrada: "", saida: "" }, { m: "", entrada: "", saida: "" }].map(({ m, entrada, saida }, i) => (
                <div key={`${m}-${i}`} className="grid grid-cols-[minmax(0,1fr)_76px_76px] gap-2 sm:grid-cols-[minmax(0,1fr)_110px_110px]">
                  <Input name="ia_modelo" defaultValue={m} placeholder="Outro modelo" aria-label="Modelo" />
                  <Input name="ia_entrada" defaultValue={entrada.replace(".", ",")} inputMode="decimal" aria-label={`Tokens lidos, ${m || "outro modelo"}`} className="tabular-nums" />
                  <Input name="ia_saida" defaultValue={saida.replace(".", ",")} inputMode="decimal" aria-label={`Tokens escritos, ${m || "outro modelo"}`} className="tabular-nums" />
                </div>
              ))}
              <FieldDescription>Para tirar um modelo, apague o nome dele.</FieldDescription>
            </TabelaPrecos>
            <div className="grid gap-6 lg:grid-cols-2">
              <TabelaPrecos titulo="Ouvir áudios" unidade="Dólares por hora de áudio">
                {Object.entries(precos.transcricao).map(([k, v]) => (
                  <Preco key={k} nome={servico(k, "transcricao")} campo={`tr_${k}`} valor={String(v).replace(".", ",")} />
                ))}
              </TabelaPrecos>
              <TabelaPrecos titulo="Mandar áudios" unidade="Dólares por mil letras">
                {Object.entries(precos.voz).map(([k, v]) => (
                  <Preco key={k} nome={nomeVoz(k)} campo={`vz_${k}`} valor={String(v).replace(".", ",")} />
                ))}
              </TabelaPrecos>
            </div>
            <Enviar pendente="Salvando…">Salvar preços</Enviar>
          </Form>
          <Separator className="my-5" />
          <Confirmar acao={restaurarPrecos} titulo="Restaurar os preços originais?" aviso="Os preços que você mudou aqui se perdem." sim="Restaurar preços" variant="outline">
            Restaurar preços originais
          </Confirmar>
        </Expansivel>
      </div>
    </>
  );
}

function Valor({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground tabular-nums">{children}</span>;
}

function TabelaPrecos({ titulo, unidade, children }: { titulo: string; unidade: string; children: ReactNode }) {
  return (
    <FieldSet className="gap-2">
      <FieldLegend variant="label" className="mb-0">
        {titulo}
      </FieldLegend>
      <FieldDescription>{unidade}</FieldDescription>
      {children}
    </FieldSet>
  );
}

function Preco({ nome, campo, valor, className }: { nome: string; campo: string; valor: string; className?: string }) {
  return (
    <Field orientation="horizontal" className={className}>
      <FieldLabel htmlFor={campo} className="min-w-0 font-normal" title={nome}>
        <span className="truncate">{nome}</span>
      </FieldLabel>
      <Input id={campo} name={campo} defaultValue={valor} inputMode="decimal" className="w-19 tabular-nums sm:w-27.5" />
    </Field>
  );
}
