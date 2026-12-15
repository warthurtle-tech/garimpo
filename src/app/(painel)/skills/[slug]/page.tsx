import { MoreHorizontal } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { apagarSkill, salvarSkillPainel } from "@/acoes/material";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { MenuAcoes } from "@/components/menu-acoes";
import { Cabecalho, Campo } from "@/components/ui";
import { db } from "@/lib/db";
import { nomeSkill } from "@/lib/nome-skill";
import type { Referencia } from "@/lib/skills";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return { title: nomeSkill((await params).slug) };
}

export default async function Skill({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await db.skill.findUnique({ where: { slug } });
  if (!s) notFound();
  const apoio = JSON.parse(s.referencias) as Referencia[];
  const nome = nomeSkill(s.slug, s.nome);
  const endereco = `/api/v1/skills/${s.slug}`;
  return (
    <div className="max-w-[860px]">
      <Cabecalho
        titulo={nome}
        voltar={{ href: "/skills", texto: "Skills" }}
        sub={s.ativa ? undefined : "Desligada: a IA não lê esta skill."}
        acoes={
          <MenuAcoes rotulo={<MoreHorizontal className="h-[18px] w-[18px]" aria-hidden />} nome="Mais ações">
            <form action={apagarSkill.bind(null, s.id)}>
              <Confirmar titulo={`Apagar a skill ${nome}?`} aviso={s.origem === "pasta" ? "O arquivo na pasta do projeto fica: ler a pasta de novo traz a skill de volta." : "O texto some daqui. Não dá para voltar atrás."} sim="Apagar skill" className="text-erro">
                Apagar skill
              </Confirmar>
            </form>
          </MenuAcoes>
        }
      />
      <Form acao={salvarSkillPainel.bind(null, s.slug)} className="caixa flex flex-col gap-4 p-4 sm:p-5">
        <Campo rotulo="Nome">
          <input name="nome" defaultValue={s.nome} className="campo" autoComplete="off" />
        </Campo>
        <Campo rotulo="Quando usar" dica="É o que um agente de fora lê para saber se a skill serve.">
          <textarea name="descricao" defaultValue={s.descricao} rows={3} className="campo" />
        </Campo>
        <Campo rotulo="Texto da skill (SKILL.md)">
          <textarea name="conteudo" defaultValue={s.conteudo} rows={24} className="campo num text-[13px] leading-[1.6] pointer-coarse:text-[16px]" spellCheck={false} />
        </Campo>
        <Enviar className="btn btn-acao self-start">Salvar skill</Enviar>
      </Form>

      <div className="caixa lista mt-6">
        {apoio.length > 0 && (
          <Expansivel dentro titulo="Arquivos de apoio" resumo={`${apoio.length} ${apoio.length === 1 ? "arquivo vai junto" : "arquivos vão juntos"} quando um agente lê a skill.`} acao="Ver">
            <ul className="flex flex-col gap-1 text-[13px]">
              {apoio.map((r) => (
                <li key={r.nome} className="num [overflow-wrap:anywhere]">
                  {r.nome}
                </li>
              ))}
            </ul>
          </Expansivel>
        )}
        <div className="flex items-center gap-4 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium">Endereço na API</p>
            <p className="num text-[13px] text-tinta-3 [overflow-wrap:anywhere]">{endereco}</p>
          </div>
          <Copiar texto={endereco} />
        </div>
      </div>
    </div>
  );
}
