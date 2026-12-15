import type { ReactNode } from "react";

import { Marca } from "@/components/marca";

/** Entrar, trocar a senha e instalar: uma coluna só. No celular fica no alto, para o teclado não cobrir o campo. */
export function TelaAcesso({ nomeSistema, titulo, sub, children }: { nomeSistema: string; titulo: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(40px,env(safe-area-inset-top))]">
      <main className="mx-auto flex w-full max-w-[360px] flex-1 flex-col sm:justify-center">
        <p className="mb-8 flex min-w-0 items-center gap-2.5 text-[15px] font-medium">
          <Marca tamanho={32} />
          <span className="min-w-0 [overflow-wrap:anywhere]">{nomeSistema}</span>
        </p>
        <h1 className="text-[26px] leading-8">{titulo}</h1>
        {sub && <p className="mt-1.5 text-[14px] text-tinta-2">{sub}</p>}
        <div className="mt-6">{children}</div>
      </main>
      <p className="mt-10 text-center text-[13px] text-tinta-3">
        Projeto aberto, criado por{" "}
        <a href="https://x.com/mongarde_" target="_blank" rel="noreferrer" className="link">
          @mongarde_
        </a>
      </p>
    </div>
  );
}
