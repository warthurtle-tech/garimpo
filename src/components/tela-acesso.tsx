import type { ReactNode } from "react";

import { Marca } from "@/components/marca";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Entrar, trocar a senha e instalar: um cartão só. No celular fica no alto, para o teclado não cobrir o campo. */
export function TelaAcesso({ nomeSistema, titulo, sub, children }: { nomeSistema: string; titulo: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col px-4 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 sm:justify-center">
        <p className="flex min-w-0 items-center justify-center gap-2.5 text-base font-medium">
          <Marca tamanho={32} />
          <span className="min-w-0 wrap-anywhere">{nomeSistema}</span>
        </p>
        <Card>
          <CardHeader>
            <CardTitle render={<h1 />} className="text-xl leading-7">
              {titulo}
            </CardTitle>
            {sub && <CardDescription>{sub}</CardDescription>}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </main>
      <p className="mt-10 text-center text-xs text-muted-foreground">
        Projeto aberto, criado por{" "}
        <a href="https://x.com/mongarde_" target="_blank" rel="noreferrer" className="link">
          @mongarde_
        </a>
      </p>
    </div>
  );
}
