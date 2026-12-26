import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { apagarSkill, salvarSkillPainel } from "@/acoes/material";
import { Cabecalho, Caixa, Campo, Linha, Lista } from "@/components/blocos";
import { Copiar, Enviar, Form } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { MenuAcoes } from "@/components/menu-acoes";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { nomeSkill } from "@/lib/nome-skill";
import { exigirUsuario } from "@/lib/sessao";
import type { Referencia } from "@/lib/skills";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return { title: nomeSkill((await params).slug) };
}

export default async function Skill({ params }: { params: Promise<{ slug: string }> }) {
  await exigirUsuario();
  const { slug } = await params;
  const s = await db.skill.findUnique({ where: { slug } });
  if (!s) notFound();
  const apoio = JSON.parse(s.referencias) as Referencia[];
  const nome = nomeSkill(s.slug, s.nome);
  const endereco = `/api/v1/skills/${s.slug}`;
  return (
    <div className="max-w-215">
      <Cabecalho
        titulo={nome}
        voltar={{ href: "/skills", texto: "Skills" }}
        sub={s.ativa ? undefined : "Desligada: a IA não lê esta skill."}
        acoes={
          <MenuAcoes
            nome="Mais ações"
            itens={[
              {
                rotulo: "Apagar skill",
                acao: apagarSkill.bind(null, s.id),
                confirmar: {
                  titulo: `Apagar a skill ${nome}?`,
                  aviso: s.origem === "pasta" ? "O arquivo na pasta do projeto fica: ler a pasta de novo traz a skill de volta." : "O texto some daqui. Não dá para voltar atrás.",
                  sim: "Apagar skill",
                },
              },
            ]}
          />
        }
      />
      <div className="flex flex-col gap-6">
        <Caixa>
          <Form acao={salvarSkillPainel.bind(null, s.slug)}>
            <Campo rotulo="Nome">
              <Input name="nome" defaultValue={s.nome} autoComplete="off" />
            </Campo>
            <Campo rotulo="Quando usar" dica="É o que um agente de fora lê para saber se a skill serve.">
              <Textarea name="descricao" defaultValue={s.descricao} className="min-h-20" />
            </Campo>
            <Campo rotulo="Texto da skill (SKILL.md)">
              <Textarea name="conteudo" defaultValue={s.conteudo} className="h-130 field-sizing-fixed leading-relaxed" spellCheck={false} />
            </Campo>
            <Enviar>Salvar skill</Enviar>
          </Form>
        </Caixa>

        <Lista>
          {apoio.length > 0 && (
            <Expansivel dentro titulo="Arquivos de apoio" resumo={`${apoio.length} ${apoio.length === 1 ? "arquivo vai junto" : "arquivos vão juntos"} quando um agente lê a skill.`} acao="Ver">
              <ul className="flex flex-col gap-1">
                {apoio.map((r) => (
                  <li key={r.nome} className="wrap-anywhere">
                    {r.nome}
                  </li>
                ))}
              </ul>
            </Expansivel>
          )}
          <Linha titulo="Endereço na API" texto={endereco}>
            <Copiar texto={endereco} />
          </Linha>
        </Lista>
      </div>
    </div>
  );
}
