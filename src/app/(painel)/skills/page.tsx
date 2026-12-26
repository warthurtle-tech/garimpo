import Link from "next/link";

import { alternarSkill, importarSkills, recarregarPasta } from "@/acoes/material";
import { BotaoLink, Cabecalho, Campo, Lista, Vazio } from "@/components/blocos";
import { Enviar, Form } from "@/components/cliente";
import { Cod } from "@/components/codigo";
import { Gaveta } from "@/components/gaveta";
import { Interruptor } from "@/components/interruptor";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { db } from "@/lib/db";
import { nomeSkill } from "@/lib/nome-skill";
import { exigirUsuario } from "@/lib/sessao";
import { REPO_PADRAO } from "@/lib/skills";
import { cn } from "@/lib/utils";

export const metadata = { title: "Skills" };

const ORIGEM: Record<string, string> = { pasta: "Da pasta do projeto", github: "Do GitHub", api: "Criada por um agente", painel: "Escrita aqui" };

export default async function Skills() {
  await exigirUsuario();
  const skills = await db.skill.findMany({ orderBy: { slug: "asc" }, select: { id: true, slug: true, nome: true, descricao: true, ativa: true, origem: true } });
  const ligadas = skills.filter((s) => s.ativa).length;
  return (
    <div className="max-w-180">
      <Cabecalho
        titulo="Skills"
        sub="Manuais que a IA lê quando você pede uma sugestão numa conversa, e que um agente de fora lê pela API. O bot não usa."
        acoes={
          <>
            <Gaveta rotulo="Importar do GitHub" variant="outline" titulo="Importar do GitHub" descricao="Cada pasta com um SKILL.md vira uma skill, com os arquivos de apoio.">
              <Form acao={importarSkills} respostaAqui>
                <Campo rotulo="Endereço do repositório">
                  <Input name="repo" type="url" defaultValue={REPO_PADRAO} autoComplete="off" spellCheck={false} required />
                </Campo>
                <Campo rotulo="Token do GitHub (opcional)" dica="Só para repositório privado. Não fica guardado.">
                  <Input name="token" type="password" autoComplete="off" />
                </Campo>
                <Enviar pendente="Importando…">Importar skills</Enviar>
              </Form>
            </Gaveta>
            <BotaoLink href="/skills/nova">Criar skill</BotaoLink>
          </>
        }
      />

      <div className="flex flex-col gap-3">
        {skills.length ? (
          <>
            <p className="text-muted-foreground tabular-nums">
              {ligadas} de {skills.length} {ligadas === 1 ? "ligada" : "ligadas"}
            </p>
            <Lista>
              {skills.map((s) => {
                const nome = nomeSkill(s.slug, s.nome);
                return (
                  <Item key={s.id} variant="row" role="listitem" className="relative hover:bg-muted has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50 has-[a:focus-visible]:ring-inset">
                    <ItemContent>
                      <ItemTitle className={cn(!s.ativa && "text-muted-foreground")}>
                        <Link href={`/skills/${s.slug}`} className="outline-none after:absolute after:inset-0">
                          {nome}
                        </Link>
                      </ItemTitle>
                      <ItemDescription className="line-clamp-2">{s.descricao || "Sem descrição."}</ItemDescription>
                      {s.origem !== "pasta" && <ItemDescription>{ORIGEM[s.origem] ?? s.origem}</ItemDescription>}
                    </ItemContent>
                    <ItemActions className="relative">
                      <Interruptor ligado={s.ativa} acao={alternarSkill.bind(null, s.id)} rotulo={`Usar ${nome}`} />
                    </ItemActions>
                  </Item>
                );
              })}
            </Lista>
          </>
        ) : (
          <Vazio titulo="Nenhuma skill" texto="Importe do GitHub, escreva a sua ou leia as que vêm com o projeto." />
        )}

        <Form acao={recarregarPasta} respostaAqui className="mt-3 gap-3">
          <p className="text-muted-foreground">
            Mexeu nos arquivos da pasta <Cod>skills/</Cod>? As editadas aqui no painel não são trocadas.
          </p>
          <Enviar variant="outline" size="sm" pendente="Lendo…">
            Ler a pasta de novo
          </Enviar>
        </Form>
      </div>
    </div>
  );
}
