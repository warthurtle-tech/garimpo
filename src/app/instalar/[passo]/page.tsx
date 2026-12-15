import { Check } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Integracao } from "@/components/integracao";
import { Marca } from "@/components/marca";
import { Linha } from "@/components/ui";
import { grupo as pegarGrupo, type GrupoId } from "@/lib/catalogo";
import { configGeral, resumoIntegracoes } from "@/lib/config";
import { exigirUsuario } from "@/lib/sessao";
import { enderecosWebhook } from "@/lib/webhooks";

export const dynamic = "force-dynamic";
export const metadata = { title: "Instalação" };

const PASSOS: { id: GrupoId; nome: string; falta: string }[] = [
  { id: "checkout", nome: "Pagamento", falta: "Sem ele, os links de pagamento ficam desligados." },
  { id: "whatsapp", nome: "WhatsApp", falta: "Sem ele, as mensagens não saem." },
  { id: "rastro", nome: "Rastro", falta: "Sem ele, os negócios entram à mão." },
  { id: "email", nome: "E-mail", falta: "Sem ele, o link de trocar a senha aparece na janela do programa." },
];

export default async function Passo({ params, searchParams }: { params: Promise<{ passo: string }>; searchParams: Promise<{ p?: string }> }) {
  await exigirUsuario();
  const [{ passo }, { p }] = await Promise.all([params, searchParams]);
  const i = PASSOS.findIndex((x) => x.id === passo);
  if (i < 0 && passo !== "pronto") notFound();
  const [geral, resumo, webhooks] = await Promise.all([configGeral(), resumoIntegracoes(), enderecosWebhook()]);
  const atual = PASSOS[i];
  const proximo = `/instalar/${PASSOS[i + 1]?.id ?? "pronto"}`;

  return (
    <div className="min-h-[100dvh] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <header className="flex h-14 items-center justify-between gap-4 border-b border-linha pl-4 pr-2 sm:pl-6 sm:pr-4">
        <span className="flex min-w-0 items-center gap-2.5 text-[15px] font-medium">
          <Marca tamanho={26} />
          <span className="truncate">{geral.nomeSistema}</span>
        </span>
        {atual && (
          <Link href="/" className="btn btn-fantasma btn-sm">
            Terminar depois
          </Link>
        )}
      </header>
      <main className="mx-auto max-w-[720px] px-4 py-6 sm:px-6 sm:py-10">
        {atual ? (
          <>
            <nav className="abas -mx-2.5 mb-6" aria-label="Passos da instalação">
              {PASSOS.map((x) => (
                <Link key={x.id} href={`/instalar/${x.id}`} aria-current={x.id === passo ? "step" : undefined}>
                  {resumo[x.id]?.ativo && <Check className="h-3.5 w-3.5 text-ok" strokeWidth={2} aria-label="Ligado:" />}
                  {x.nome}
                </Link>
              ))}
            </nav>
            <h1 className="text-[24px] leading-8">{pegarGrupo(atual.id).pergunta}</h1>
            <p className="mt-1 max-w-[62ch] text-[14px] text-tinta-3">
              {atual.id === "rastro" && "As fontes que você ligar buscam juntas. "}
              Ao salvar, o Garimpo testa na hora. Dá para trocar depois em Conexões.
            </p>
            <div className="mt-6">
              <Integracao grupoId={atual.id} resumo={resumo[atual.id]} escolhido={p} proximo={proximo} webhooks={webhooks} />
            </div>
            <div className="mt-5 flex items-center justify-between gap-4">
              <p className="num text-[13px] text-tinta-3">
                Passo {i + 1} de {PASSOS.length}
              </p>
              <Link href={proximo} className={resumo[atual.id]?.ativo ? "btn btn-acao" : "btn btn-linha"}>
                {resumo[atual.id]?.ativo ? "Continuar" : "Pular por agora"}
              </Link>
            </div>
          </>
        ) : (
          <Pronto resumo={resumo} />
        )}
      </main>
    </div>
  );
}

function Pronto({ resumo }: { resumo: Awaited<ReturnType<typeof resumoIntegracoes>> }) {
  const faltam = PASSOS.filter((x) => !resumo[x.id]?.ativo).length;
  return (
    <>
      <h1 className="text-[24px] leading-8">Pronto para usar</h1>
      <p className="mt-1 text-[14px] text-tinta-3">{faltam ? "O que ficou para depois também está em Conexões." : "Tudo ligado."}</p>
      <div className="caixa lista mt-6">
        {PASSOS.map((x) => {
          const ok = !!resumo[x.id]?.ativo;
          return (
            <Linha key={x.id} titulo={x.nome} selo={ok && <span className="selo selo-ok">Ligado</span>} texto={ok ? undefined : x.falta}>
              {!ok && (
                <Link href={`/instalar/${x.id}`} className="btn btn-linha btn-sm">
                  Ligar
                </Link>
              )}
            </Linha>
          );
        })}
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/rastro" className="btn btn-acao">
          Buscar os primeiros negócios
        </Link>
        <Link href="/" className="btn btn-linha">
          Ir para o painel
        </Link>
      </div>
      <p className="mt-8 text-[14px] text-tinta-3">
        O Garimpo é grátis. Quem quiser ajudar quem criou pode{" "}
        <Link href="/pedagio" className="link">
          pagar o pedágio
        </Link>
        : cinco favores que não custam nada.
      </p>
    </>
  );
}
