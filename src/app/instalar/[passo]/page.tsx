import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Abas } from "@/components/abas";
import { BotaoLink, Cabecalho, Linha, Lista } from "@/components/blocos";
import { Integracao } from "@/components/integracao";
import { Marca } from "@/components/marca";
import { Badge } from "@/components/ui/badge";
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
    <div className="min-h-dvh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <header className="flex h-14 items-center justify-between gap-4 border-b pr-2 pl-4 sm:pr-4 sm:pl-6">
        <span className="flex min-w-0 items-center gap-2.5 font-medium">
          <Marca tamanho={26} />
          <span className="truncate">{geral.nomeSistema}</span>
        </span>
        {atual && (
          <BotaoLink href="/" variant="ghost" size="sm">
            Terminar depois
          </BotaoLink>
        )}
      </header>
      <main className="mx-auto max-w-192 px-4 py-6 sm:px-6 sm:py-10">
        {atual ? (
          <>
            <Abas
              nome="Passos da instalação"
              variante="linha"
              atual={passo}
              className="mb-6"
              itens={PASSOS.map((x) => ({
                id: x.id,
                href: `/instalar/${x.id}`,
                rotulo: (
                  <>
                    {resumo[x.id]?.ativo && <CheckIcon className="text-success" aria-label="Ligado:" />}
                    {x.nome}
                  </>
                ),
              }))}
            />
            <Cabecalho titulo={pegarGrupo(atual.id).pergunta} sub={`${atual.id === "rastro" ? "As fontes que você ligar buscam juntas. " : ""}Ao salvar, o Garimpo testa na hora. Dá para trocar depois em Conexões.`} />
            <Integracao grupoId={atual.id} resumo={resumo[atual.id]} escolhido={p} proximo={proximo} webhooks={webhooks} />
            <div className="mt-5 flex items-center justify-between gap-4">
              <p className="text-muted-foreground tabular-nums">
                Passo {i + 1} de {PASSOS.length}
              </p>
              <BotaoLink href={proximo} variant={resumo[atual.id]?.ativo ? "default" : "outline"}>
                {resumo[atual.id]?.ativo ? "Continuar" : "Pular por agora"}
              </BotaoLink>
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
      <Cabecalho titulo="Pronto para usar" sub={faltam ? "O que ficou para depois também está em Conexões." : "Tudo ligado."} />
      <Lista>
        {PASSOS.map((x) => {
          const ok = !!resumo[x.id]?.ativo;
          return (
            <Linha key={x.id} titulo={x.nome} selo={ok && <Badge variant="success">Ligado</Badge>} texto={ok ? undefined : x.falta}>
              {!ok && (
                <BotaoLink href={`/instalar/${x.id}`} variant="outline" size="sm">
                  Ligar
                </BotaoLink>
              )}
            </Linha>
          );
        })}
      </Lista>
      <div className="mt-6 flex flex-wrap gap-2">
        <BotaoLink href="/rastro">Buscar os primeiros negócios</BotaoLink>
        <BotaoLink href="/" variant="outline">
          Ir para o painel
        </BotaoLink>
      </div>
      <p className="mt-8 text-muted-foreground">
        O Garimpo é grátis. Quem quiser ajudar quem criou pode{" "}
        <Link href="/pedagio" className="link">
          pagar o pedágio
        </Link>
        : cinco favores que não custam nada.
      </p>
    </>
  );
}
