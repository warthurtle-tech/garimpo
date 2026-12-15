import { salvarSkillPainel } from "@/acoes/material";
import { Enviar, Form } from "@/components/cliente";
import { Cabecalho, Campo } from "@/components/ui";

export const metadata = { title: "Criar skill" };

const MODELO = `---
name: minha-skill
description: Quando a IA deve usar esta skill, numa frase.
---

# Minha skill

## O que fazer
1. ...

## O que nunca fazer
- ...
`;

export default function NovaSkill() {
  return (
    <div className="max-w-[860px]">
      <Cabecalho titulo="Criar skill" voltar={{ href: "/skills", texto: "Skills" }} />
      <Form acao={salvarSkillPainel.bind(null, null)} className="caixa flex flex-col gap-4 p-4 sm:p-5">
        <Campo rotulo="Nome" dica="Vira o endereço dela, sem acento e com traços.">
          <input name="slug" className="campo" placeholder="Ex.: abordagem para clínicas" maxLength={80} autoComplete="off" required autoFocus />
        </Campo>
        <Campo rotulo="Texto da skill (SKILL.md)" dica="A linha description diz quando usar a skill.">
          <textarea name="conteudo" defaultValue={MODELO} rows={20} className="campo num text-[13px] leading-[1.6] pointer-coarse:text-[16px]" spellCheck={false} />
        </Campo>
        <Enviar className="btn btn-acao self-start">Criar skill</Enviar>
      </Form>
    </div>
  );
}
