import Link from "next/link";
import type { ReactNode } from "react";

/** Página que não existe ou que deu erro: o que houve e para onde ir. */
export function TelaAviso({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-[440px] flex-col justify-center px-4 py-16">
      <h1 className="text-[24px] leading-8">{titulo}</h1>
      <p className="mt-2 text-tinta-2">{texto}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {acao}
        <Link href="/" className={`btn ${acao ? "btn-linha" : "btn-acao"}`}>
          Ir para a visão geral
        </Link>
      </div>
    </div>
  );
}
