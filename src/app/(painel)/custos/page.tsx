import Link from "next/link";
import type { ReactNode } from "react";

import { restaurarPrecos, salvarPrecosAcao } from "@/acoes/travas";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { GraficoDias } from "@/components/grafico-dias";
import { Aviso, Barras, Cabecalho, Caixa, Numeros, quando, Vazio } from "@/components/ui";
import { GRUPOS } from "@/lib/catalogo";
import { enderecoPublico } from "@/lib/config";
import { lerPrecos, resumoCustos, type Periodo } from "@/lib/custos";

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
          <nav className="segmento" aria-label="Período">
            {PERIODOS.map((x) => (
              <Link key={x.id} href={x.id === "30d" ? "/custos" : `/custos?p=${x.id}`} aria-current={x.id === periodo ? "page" : undefined}>
                {x.nome}
              </Link>
            ))}
          </nav>
        }
      />

      {r.semPreco > 0 && (
        <Aviso tipo="alerta" className="mb-5">
          {r.semPreco === 1 ? "1 uso entrou como R$ 0" : `${inteiro(r.semPreco)} usos entraram como R$ 0`} porque o modelo não está na tabela de preços.{" "}
          <a href="#precos" className="underline underline-offset-2">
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
                <p className="text-[14px] text-tinta-3">Nenhum gasto no período.</p>
              )}
            </Caixa>
            <Caixa titulo="Com quem gastou mais" corpo={r.porNegocio.length ? "" : undefined}>
              {r.porNegocio.length ? (
                <ul className="lista">
                  {r.porNegocio.slice(0, 8).map((x) => {
                    const miolo = (
                      <>
                        <span className="min-w-0 truncate">{x.nome === "(apagado)" ? "Negócio apagado" : x.nome}</span>
                        <span className="num shrink-0 text-tinta-2">{dinheiro(reais(x.usd))}</span>
                      </>
                    );
                    const classe = "flex min-h-11 items-center justify-between gap-4 px-4 py-2 text-[14px] sm:px-5";
                    return (
                      <li key={x.id}>
                        {x.nome === "(apagado)" ? (
                          <div className={`${classe} text-tinta-3`}>{miolo}</div>
                        ) : (
                          <Link href={`/conversas?n=${x.id}`} className={`linha-clicavel focus-visible:outline-offset-[-2px] ${classe}`}>
                            {miolo}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[14px] text-tinta-3">Nenhuma conversa com gasto no período.</p>
              )}
            </Caixa>
          </div>
        </>
      )}

      <div className="space-y-3">
        {r.porModelo.length > 0 && (
          <Expansivel titulo="Serviços usados" resumo={[...new Set(r.porModelo.map((x) => servico(x.provedor, x.grupo)))].join(", ")} acao="Ver">
            <ul className="lista -mx-4 border-t border-linha sm:-mx-5">
              {r.porModelo.map((x) => (
                <li key={`${x.grupo}-${x.provedor}-${x.modelo}`} className="flex items-center justify-between gap-4 px-4 py-3 last:pb-0 sm:px-5">
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium [overflow-wrap:anywhere]">{x.modelo || servico(x.provedor, x.grupo)}</p>
                    <p className="num text-[13px] text-tinta-3">
                      {[
                        x.modelo && servico(x.provedor, x.grupo),
                        contar(x.chamadas, "uso", "usos"),
                        x.tokensEntrada + x.tokensSaida > 0 && `${compacto(x.tokensEntrada)} tokens lidos e ${compacto(x.tokensSaida)} escritos`,
                        x.segundos > 0 && `${(x.segundos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} min de áudio`,
                        !x.segundos && x.caracteres > 0 && `${compacto(x.caracteres)} letras faladas`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <span className="num shrink-0 text-[14px]">{x.usd === 0 && x.provedor === "local" ? "Grátis" : dinheiro(reais(x.usd))}</span>
                </li>
              ))}
            </ul>
          </Expansivel>
        )}

        {r.agentes.length > 0 && (
          <Expansivel titulo="Programas de fora" resumo="Quem usa o Garimpo com uma chave de acesso" acao="Ver">
            <ul className="lista -mx-4 border-y border-linha sm:-mx-5">
              {r.agentes.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{a.nome}</p>
                    <p className="text-[13px] text-tinta-3">{[a.chamadasApi ? contar(a.chamadasApi, "uso", "usos") : "Nunca usado", a.ultimoUsoEm ? `último ${quando(a.ultimoUsoEm)}` : null, !a.ativa && "chave desligada"].filter(Boolean).join(", ")}</p>
                  </div>
                  <span className="num shrink-0 text-[14px] text-tinta-2">{a.reportes ? dinheiro(reais(a.usd)) : "Custo não informado"}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[14px] text-tinta-2">Esses programas gastam na conta de quem os usa. Para o valor aparecer aqui, cole este pedido nas instruções do programa:</p>
            <pre className="codigo mt-3 max-h-40 !whitespace-pre-wrap [overflow-wrap:anywhere]">{pedido}</pre>
            <div className="mt-3 flex flex-wrap gap-2">
              <Copiar texto={pedido} rotulo="Copiar pedido" />
              <Link href="/chaves" className="btn btn-fantasma btn-sm">
                Ver chaves de acesso
              </Link>
            </div>
          </Expansivel>
        )}

        <Expansivel ancora="precos" titulo="Tabela de preços" resumo={`Dólar a ${dinheiro(precos.dolar)}, ${contar(modelos.length, "modelo", "modelos")}`}>
          <Form acao={salvarPrecosAcao} className="flex flex-col gap-6">
            <p className="max-w-[68ch] text-[14px] text-tinta-2">O Garimpo calcula os gastos com estes preços, em dólar. Conferidos em 30/11/2026: se um serviço mudar o preço, atualize aqui.</p>
            <label className="flex items-center justify-between gap-4 text-[14px] font-medium sm:w-[300px]">
              Dólar em reais
              <input name="dolar" defaultValue={precos.dolar.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} inputMode="decimal" className="campo num max-w-[110px]" />
            </label>
            <TabelaPrecos titulo="Modelos de texto" unidade="Dólares por 1 milhão de tokens">
              <div className="grid grid-cols-[minmax(0,1fr)_76px_76px] gap-2 text-[13px] text-tinta-3 sm:grid-cols-[minmax(0,1fr)_110px_110px]">
                <span>Modelo</span>
                <span>Lidos</span>
                <span>Escritos</span>
              </div>
              {[...modelos.map(([m, x]) => ({ m, entrada: String(x.entrada), saida: String(x.saida) })), { m: "", entrada: "", saida: "" }, { m: "", entrada: "", saida: "" }].map(({ m, entrada, saida }, i) => (
                <div key={`${m}-${i}`} className="grid grid-cols-[minmax(0,1fr)_76px_76px] gap-2 sm:grid-cols-[minmax(0,1fr)_110px_110px]">
                  <input name="ia_modelo" defaultValue={m} placeholder="Outro modelo" aria-label="Modelo" className="campo text-[14px]" />
                  <input name="ia_entrada" defaultValue={entrada.replace(".", ",")} inputMode="decimal" aria-label={`Tokens lidos, ${m || "outro modelo"}`} className="campo num text-[14px]" />
                  <input name="ia_saida" defaultValue={saida.replace(".", ",")} inputMode="decimal" aria-label={`Tokens escritos, ${m || "outro modelo"}`} className="campo num text-[14px]" />
                </div>
              ))}
              <p className="text-[13px] text-tinta-3">Para tirar um modelo, apague o nome dele.</p>
            </TabelaPrecos>
            <div className="grid gap-6 lg:grid-cols-2">
              <TabelaPrecos titulo="Ouvir áudios" unidade="Dólares por hora de áudio">
                {Object.entries(precos.transcricao).map(([k, v]) => (
                  <Preco key={k} nome={servico(k, "transcricao")} campo={`tr_${k}`} valor={v} />
                ))}
              </TabelaPrecos>
              <TabelaPrecos titulo="Mandar áudios" unidade="Dólares por mil letras">
                {Object.entries(precos.voz).map(([k, v]) => (
                  <Preco key={k} nome={nomeVoz(k)} campo={`vz_${k}`} valor={v} />
                ))}
              </TabelaPrecos>
            </div>
            <div>
              <Enviar pendente="Salvando…">Salvar preços</Enviar>
            </div>
          </Form>
          <form action={restaurarPrecos} className="mt-5 border-t border-linha pt-4">
            <Confirmar titulo="Restaurar os preços originais?" aviso="Os preços que você mudou aqui se perdem." sim="Restaurar preços" className="btn btn-linha btn-sm">
              Restaurar preços originais
            </Confirmar>
          </form>
        </Expansivel>
      </div>
    </>
  );
}

function TabelaPrecos({ titulo, unidade, children }: { titulo: string; unidade: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="text-[14px] font-medium">{titulo}</legend>
      <p className="mb-2.5 text-[13px] text-tinta-3">{unidade}</p>
      <div className="grid gap-2">{children}</div>
    </fieldset>
  );
}

function Preco({ nome, campo, valor }: { nome: string; campo: string; valor: number }) {
  return (
    <label className="grid grid-cols-[minmax(0,1fr)_76px] items-center gap-3 text-[14px] sm:grid-cols-[minmax(0,1fr)_110px]">
      <span className="truncate" title={nome}>
        {nome}
      </span>
      <input name={campo} defaultValue={String(valor).replace(".", ",")} inputMode="decimal" className="campo num text-[14px]" />
    </label>
  );
}
