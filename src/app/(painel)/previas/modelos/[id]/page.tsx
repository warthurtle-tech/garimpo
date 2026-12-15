import { MoreHorizontal } from "lucide-react";
import { notFound } from "next/navigation";

import { apagarModelo, salvarModelo } from "@/acoes/material";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { MenuAcoes } from "@/components/menu-acoes";
import { QuadroModelo } from "@/components/quadro-modelo";
import { TextosModelo } from "@/components/textos-modelo";
import { Cabecalho, Caixa, Campo } from "@/components/ui";
import { db } from "@/lib/db";
import { candidatos, marcacoes, VARIAVEIS, type Troca } from "@/lib/modelos";

export const metadata = { title: "Modelo" };

export default async function Modelo({ params }: { params: Promise<{ id: string }> }) {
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
            <a href={`/ver-modelo/${m.id}`} target="_blank" rel="noreferrer" className="btn btn-linha">
              Abrir em outra aba
            </a>
            <MenuAcoes rotulo={<MoreHorizontal className="h-4 w-4" aria-hidden />} nome="Mais ações do modelo">
              <form action={apagarModelo.bind(null, m.id)}>
                <Confirmar
                  titulo={`Apagar o modelo ${m.nome}?`}
                  aviso={usado ? `${usado === 1 ? "A prévia feita" : `As ${usado} prévias feitas`} com ele também ${usado === 1 ? "some, e o link para" : "somem, e os links param"} de abrir. Não dá para desfazer.` : "Não dá para desfazer."}
                  sim="Apagar modelo"
                  className="text-erro"
                >
                  Apagar modelo
                </Confirmar>
              </form>
            </MenuAcoes>
          </>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <Caixa titulo="Textos do modelo" sub="Escolha o que muda para cada cliente. O resto fica igual em todas as prévias." corpo="">
            {lista.length ? (
              <TextosModelo id={m.id} lista={lista} campos={campos} escolhidos={Object.fromEntries(trocas.map((t) => [t.de, t.para]))} />
            ) : (
              <p className="px-4 py-5 text-[14px] text-tinta-3 sm:px-5">Este modelo já troca os dados do cliente sozinho. Não há mais nada para escolher.</p>
            )}
          </Caixa>

          <Caixa titulo="Nome e uso">
            <Form acao={salvarModelo.bind(null, m.id)} className="flex flex-col gap-4">
              <Campo rotulo="Nome do modelo">
                <input name="nome" defaultValue={m.nome} className="campo" required />
              </Campo>
              <label className="flex items-center gap-2.5 text-[14px]">
                <input type="checkbox" name="ativo" defaultChecked={m.ativo} className="caixinha" /> Oferecer este modelo ao gerar uma prévia
              </label>
              <details>
                <summary className="toque w-fit text-[14px] text-tinta-2 hover:text-tinta">Editar o código da página</summary>
                <div className="mt-3">
                  <textarea name="html" defaultValue={m.html} rows={16} className="campo font-mono text-[13px]" spellCheck={false} aria-label="Código da página" />
                  <p className="mt-3 text-[13px] text-tinta-3">
                    Escreva o dado do cliente entre chaves duplas, como <code className="font-mono text-tinta-2">{"{{nome}}"}</code>. Um nome que não está na lista, como <code className="font-mono text-tinta-2">{"{{slogan}}"}</code>, vira uma pergunta na hora de gerar a prévia.
                  </p>
                  <dl className="mt-3 grid gap-x-5 gap-y-1 text-[13px] sm:grid-cols-2">
                    {VARIAVEIS.map((v) => (
                      <div key={v.id} className="flex items-baseline justify-between gap-3">
                        <dt className="text-tinta-3">{v.rotulo}</dt>
                        <dd className="font-mono text-[12px]">{`{{${v.id}}}`}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </details>
              <div>
                <Enviar className="btn btn-linha" pendente="Salvando…">
                  Salvar modelo
                </Enviar>
              </div>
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
