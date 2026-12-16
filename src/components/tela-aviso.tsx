import type { ReactNode } from "react";

import { BotaoLink } from "@/components/blocos";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

/** Página que não existe ou que deu erro: o que houve e para onde ir. */
export function TelaAviso({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <Empty className="min-h-[60dvh]">
      <EmptyHeader>
        <EmptyTitle render={<h1 />} className="text-xl leading-7">
          {titulo}
        </EmptyTitle>
        <EmptyDescription>{texto}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center gap-2">
        {acao}
        <BotaoLink href="/" variant={acao ? "outline" : "default"}>
          Ir para a visão geral
        </BotaoLink>
      </EmptyContent>
    </Empty>
  );
}
