import Link from "next/link";

import { alternarSkill, importarSkills, recarregarPasta } from "@/acoes/material";
import { Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Interruptor } from "@/components/interruptor";
import { Cabecalho, Campo, Vazio } from "@/components/ui";
import { db } from "@/lib/db";
import { nomeSkill } from "@/lib/nome-skill";
import { REPO_PADRAO } from "@/lib/skills";

export const metadata = { title: "Skills" };

const ORIGEM: Record<string, string> = { pasta: "Da pasta do projeto", github: "Do GitHub", api: "Criada por um agente", painel: "Escrita aqui" };

export default async function Skills() {
  const skills = await db.skill.findMany({ orderBy: { slug: "asc" }, select: { id: true, slug: true, nome: true, descricao: true, ativa: true, origem: true } });
  const ligadas = skills.filter((s) => s.ativa).length;
  return (
    <div className="max-w-[720px]">
      <Cabecalho
        titulo="Skills"
        sub="Manuais que a IA lê quando você pede uma sugestão numa conversa, e que um agente de fora lê pela API. O bot não usa."
        acoes={
          <>
            <Gaveta rotulo="Importar do GitHub" icone={null} botao="btn btn-linha" titulo="Importar do GitHub" descricao="Cada pasta com um SKILL.md vira uma skill, com os arquivos de apoio.">
              <Form acao={importarSkills} className="flex flex-col gap-4">
                <Campo rotulo="Endereço do repositório">
                  <input name="repo" type="url" className="campo" defaultValue={REPO_PADRAO} autoComplete="off" spellCheck={false} required />
                </Campo>
                <Campo rotulo="Token do GitHub (opcional)" dica="Só para repositório privado. Não fica guardado.">
                  <input name="token" type="password" className="campo" autoComplete="off" />
                </Campo>
                <Enviar className="btn btn-acao self-start" pendente="Importando…">
                  Importar skills
                </Enviar>
              </Form>
            </Gaveta>
            <Link href="/skills/nova" className="btn btn-acao">
              <Icone nome="mais" className="h-4 w-4" /> Criar skill
            </Link>
          </>
        }
      />

      {skills.length ? (
        <>
          <p className="mb-2.5 text-[13px] text-tinta-3">
            <span className="num">{ligadas}</span> de <span className="num">{skills.length}</span> {ligadas === 1 ? "ligada" : "ligadas"}
          </p>
          <ul className="caixa lista">
            {skills.map((s) => {
              const nome = nomeSkill(s.slug, s.nome);
              return (
                <li key={s.id} className="linha-clicavel flex items-center gap-4 pr-4 hover:bg-realce sm:pr-5">
                  <Link href={`/skills/${s.slug}`} className="min-w-0 flex-1 py-3 pl-4 focus-visible:outline-offset-[-2px] sm:pl-5">
                    <span className={`block text-[15px] font-medium [overflow-wrap:anywhere] ${s.ativa ? "" : "text-tinta-3"}`}>{nome}</span>
                    <span className="line-clamp-2 text-[13px] text-tinta-3 [overflow-wrap:anywhere]">{s.descricao || "Sem descrição."}</span>
                    {s.origem !== "pasta" && <span className="mt-0.5 block text-[13px] text-tinta-3">{ORIGEM[s.origem] ?? s.origem}</span>}
                  </Link>
                  <Interruptor ligado={s.ativa} acao={alternarSkill.bind(null, s.id)} rotulo={`Usar ${nome}`} />
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <Vazio titulo="Nenhuma skill" texto="Importe do GitHub, escreva a sua ou leia as que vêm com o projeto." />
      )}

      <Form acao={recarregarPasta} className="mt-4 text-[14px] text-tinta-3">
        <p>
          Mexeu nos arquivos da pasta <code className="cod">skills/</code>? As editadas aqui no painel não são trocadas.
        </p>
        <Enviar className="btn btn-linha btn-sm mt-2" pendente="Lendo…">
          Ler a pasta de novo
        </Enviar>
      </Form>
    </div>
  );
}
