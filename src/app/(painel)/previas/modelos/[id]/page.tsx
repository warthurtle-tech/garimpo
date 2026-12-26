import { notFound } from "next/navigation";

import { apagarModelo, salvarModelo } from "@/acoes/material";
import { BotaoLink, Cabecalho, Caixa, Campo } from "@/components/blocos";
import { Enviar, Form } from "@/components/cliente";
import { Cod } from "@/components/codigo";
import { Caixinha } from "@/components/escolhas";
import { Recolhido } from "@/components/gaveta";
import { MenuAcoes } from "@/components/menu-acoes";
import { QuadroModelo } from "@/components/quadro-modelo";
import { TextosModelo } from "@/components/textos-modelo";
import { CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { candidatos, marcacoes, VARIAVEIS, type Troca } from "@/lib/modelos";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Modelo" };

export default async function Modelo({ params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const m = await db.modelo.findUnique({ where: { id }, include: { _count: { select: { previas: true } } } });
  if (!m) notFound();
  let trocas: Troca[] = [];
  try {
    trocas = JSON.parse(m.trocas);
  } catch {
    /* sem trocas */
  }
  const lista = candidatos(m.html);
  for (const t of trocas) if (!lista.some((c) => c.texto === t.de)) lista.unshift({ texto: t.de, onde: "troca salva", sugestao: t.para });
  const padrao = new Set<string>(VARIAVEIS.map((v) => v.id));
  const proprios = [...new Set([...marcacoes(m.html), ...trocas.map((t) => t.para)])].filter((v) => !padrao.has(v));
  const campos = [...VARIAVEIS.map((v) => ({ id: v.id as string, rotulo: v.rotulo as string })), ...proprios.map((v) => ({ id: v, rotulo: v.replace(/_/g, " ") }))];
  const usado = m._count.previas;

  return (
    <>
      <Cabecalho
        titulo={m.nome}
        voltar={{ href: "/previas?ver=modelos", texto: "Modelos" }}
        sub={[usado ? `Usado em ${usado === 1 ? "1 prévia" : `${usado} prévias`}` : "Ainda não usado", !m.ativo && "desligado"].filter(Boolean).join(", ")}
        acoes={
          <>
            <BotaoLink href={`/ver-modelo/${m.id}`} novaAba variant="outline">
              Abrir em outra aba
            </BotaoLink>
            <MenuAcoes
              nome="Mais ações do modelo"
              itens={[
                {
                  rotulo: "Apagar modelo",
                  acao: apagarModelo.bind(null, m.id),
                  confirmar: {
                    titulo: `Apagar o modelo ${m.nome}?`,
                    aviso: usado ? `${usado === 1 ? "A prévia feita" : `As ${usado} prévias feitas`} com ele também ${usado === 1 ? "some, e o link para" : "somem, e os links param"} de abrir. Não dá para desfazer.` : "Não dá para desfazer.",
                    sim: "Apagar modelo",
                  },
                },
              ]}
            />
          </>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <Caixa titulo="Textos do modelo" sub="Escolha o que muda para cada cliente. O resto fica igual em todas as prévias." rente>
            {lista.length ? (
              <TextosModelo id={m.id} lista={lista} campos={campos} escolhidos={Object.fromEntries(trocas.map((t) => [t.de, t.para]))} />
            ) : (
              <CardContent className="py-5 text-muted-foreground">Este modelo já troca os dados do cliente sozinho. Não há mais nada para escolher.</CardContent>
            )}
          </Caixa>

          <Caixa titulo="Nome e uso">
            <Form acao={salvarModelo.bind(null, m.id)}>
              <Campo rotulo="Nome do modelo">
                <Input name="nome" defaultValue={m.nome} required />
              </Campo>
              <Caixinha name="ativo" value="on" padrao={m.ativo}>
                Oferecer este modelo ao gerar uma prévia
              </Caixinha>
              <Recolhido abrir="Editar o código da página" fechar="Esconder o código" manter>
                <div className="flex flex-col gap-3">
                  <Textarea name="html" defaultValue={m.html} className="h-90 font-mono field-sizing-fixed" spellCheck={false} aria-label="Código da página" />
                  <p className="text-muted-foreground">
                    Escreva o dado do cliente entre chaves duplas, como <Cod>{"{{nome}}"}</Cod>. Um nome que não está na lista, como <Cod>{"{{slogan}}"}</Cod>, vira uma pergunta na hora de gerar a prévia.
                  </p>
                  <dl className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
                    {VARIAVEIS.map((v) => (
                      <div key={v.id} className="flex items-baseline justify-between gap-3">
                        <dt className="text-muted-foreground">{v.rotulo}</dt>
                        <dd className="font-mono text-xs">{`{{${v.id}}}`}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </Recolhido>
              <Enviar variant="outline" pendente="Salvando…">
                Salvar modelo
              </Enviar>
            </Form>
          </Caixa>
        </div>

        <div className="min-w-0 xl:sticky xl:top-5">
          <QuadroModelo src={`/ver-modelo/${m.id}`} versao={m.atualizadoEm.toISOString()} />
        </div>
      </div>
    </>
  );
}
