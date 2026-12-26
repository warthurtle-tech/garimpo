import { salvarSkillPainel } from "@/acoes/material";
import { Cabecalho, Caixa, Campo } from "@/components/blocos";
import { Enviar, Form } from "@/components/cliente";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { exigirUsuario } from "@/lib/sessao";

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

export default async function NovaSkill() {
  await exigirUsuario();
  return (
    <div className="max-w-215">
      <Cabecalho titulo="Criar skill" voltar={{ href: "/skills", texto: "Skills" }} />
      <Caixa>
        <Form acao={salvarSkillPainel.bind(null, null)}>
          <Campo rotulo="Nome" dica="Vira o endereço dela, sem acento e com traços.">
            <Input name="slug" placeholder="Ex.: abordagem para clínicas" maxLength={80} autoComplete="off" required autoFocus />
          </Campo>
          <Campo rotulo="Texto da skill (SKILL.md)" dica="A linha description diz quando usar a skill.">
            <Textarea name="conteudo" defaultValue={MODELO} className="h-100 field-sizing-fixed leading-relaxed" spellCheck={false} />
          </Campo>
          <Enviar>Criar skill</Enviar>
        </Form>
      </Caixa>
    </div>
  );
}
