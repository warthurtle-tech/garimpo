"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { publicarPreviaNoPages, statusPrevia } from "@/acoes/operacao";
import { AprovarSite } from "@/components/aprovar-site";
import { BotaoLink } from "@/components/blocos";
import { Copiar, SEM_RESPOSTA } from "@/components/cliente";
import { MenuAcoes } from "@/components/menu-acoes";
import { cn } from "@/lib/utils";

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
      setRetorno(await publicarPreviaNoPages(p.id).catch(() => ({ ok: false, mensagem: SEM_RESPOSTA })));
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {!descartada && p.aprovar && <AprovarSite previaId={p.id} nome={p.nome} />}
        {noAr && <Copiar texto={p.link} rotulo="Copiar link" />}
        <BotaoLink href={`/p/${p.slug}`} novaAba variant="outline" size="sm" aria-label={`Abrir a prévia de ${p.nome} em outra aba`}>
          Abrir
        </BotaoLink>
        {!descartada && (
          <MenuAcoes
            nome={`Mais ações da prévia de ${p.nome}`}
            variant="ghost"
            size="icon-sm"
            disabled={publicando}
            itens={[
              noAr && p.status === "RASCUNHO" && { rotulo: "Marcar como enviada", acao: statusPrevia.bind(null, p.id, "ENVIADA") },
              noAr && pages && { rotulo: p.publicada ? "Atualizar no Cloudflare" : "Publicar no Cloudflare", aoEscolher: publicar },
              {
                rotulo: "Descartar",
                acao: statusPrevia.bind(null, p.id, "DESCARTADA"),
                confirmar: { titulo: "Descartar esta prévia?", aviso: p.aprovar ? "Ela sai da lista de sites para aprovar." : "O link para de abrir para quem já recebeu.", sim: "Descartar" },
              },
            ]}
          />
        )}
      </div>
      {(publicando || retorno?.mensagem) && (
        <p role={retorno && !retorno.ok ? "alert" : "status"} className={cn("wrap-anywhere", publicando ? "text-muted-foreground" : retorno?.ok ? "text-success" : "text-destructive")}>
          {publicando ? "Publicando no Cloudflare…" : retorno?.mensagem}
        </p>
      )}
    </div>
  );
}
