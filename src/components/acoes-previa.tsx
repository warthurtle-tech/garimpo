"use client";

import { MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { publicarPreviaNoPages, statusPrevia } from "@/acoes/operacao";
import { AprovarSite } from "@/components/aprovar-site";
import { Confirmar, Copiar } from "@/components/cliente";
import { MenuAcoes } from "@/components/menu-acoes";

export type PreviaNaTela = {
  id: string;
  slug: string;
  /** O endereço que vai para o cliente. */
  link: string;
  /** Nome do negócio. */
  nome: string;
  status: string;
  aprovar: boolean;
  vencida: boolean;
  /** Já está no Cloudflare. */
  publicada: boolean;
};

/** O que dá para fazer com uma prévia: aprovar ou copiar o link à vista, o resto no menu. */
export function AcoesPrevia({ p, pages }: { p: PreviaNaTela; /** Cloudflare ligado em Conexões. */ pages: boolean }) {
  const router = useRouter();
  const [retorno, setRetorno] = useState<{ ok: boolean; mensagem?: string } | null>(null);
  const [publicando, iniciar] = useTransition();
  const descartada = p.status === "DESCARTADA";
  const noAr = !descartada && !p.aprovar && !p.vencida;

  const publicar = () =>
    iniciar(async () => {
      setRetorno(null);
      setRetorno(await publicarPreviaNoPages(p.id).catch(() => ({ ok: false, mensagem: "Sem resposta do servidor. Tente de novo." })));
      router.refresh();
    });

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {!descartada && p.aprovar && <AprovarSite previaId={p.id} nome={p.nome} />}
        {noAr && <Copiar texto={p.link} rotulo="Copiar link" />}
        <a href={`/p/${p.slug}`} target="_blank" rel="noreferrer" className="btn btn-linha btn-sm" aria-label={`Abrir a prévia de ${p.nome} em outra aba`}>
          Abrir
        </a>
        {!descartada && (
          <MenuAcoes rotulo={<MoreHorizontal className="h-4 w-4" aria-hidden />} nome={`Mais ações da prévia de ${p.nome}`} botao="btn btn-fantasma btn-sm btn-icone" desligado={publicando}>
            {noAr && p.status === "RASCUNHO" && (
              <form action={statusPrevia.bind(null, p.id, "ENVIADA")}>
                <button>Marcar como enviada</button>
              </form>
            )}
            {noAr && pages && (
              <button type="button" onClick={publicar}>
                {p.publicada ? "Atualizar no Cloudflare" : "Publicar no Cloudflare"}
              </button>
            )}
            <form action={statusPrevia.bind(null, p.id, "DESCARTADA")}>
              <Confirmar titulo="Descartar esta prévia?" aviso={p.aprovar ? "Ela sai da lista de sites para aprovar." : "O link para de abrir para quem já recebeu."} sim="Descartar" className="text-erro">
                Descartar
              </Confirmar>
            </form>
          </MenuAcoes>
        )}
      </div>
      {(publicando || retorno?.mensagem) && (
        <p role={retorno && !retorno.ok ? "alert" : "status"} className={`mt-2 text-[13px] [overflow-wrap:anywhere] ${publicando ? "text-tinta-3" : retorno?.ok ? "text-ok" : "text-erro"}`}>
          {publicando ? "Publicando no Cloudflare…" : retorno?.mensagem}
        </p>
      )}
    </>
  );
}
