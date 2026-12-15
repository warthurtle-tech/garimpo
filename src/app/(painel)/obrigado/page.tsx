import { ArrowUpRight } from "lucide-react";
import { Suspense } from "react";

import { Cabecalho, Linha } from "@/components/ui";
import { lerAtualizacao, lerEstrelas, REPO } from "@/lib/comunidade";
import { NOVIDADES } from "@/lib/novidades";

export const metadata = { title: "Obrigado e novidades" };
export const dynamic = "force-dynamic";

const POR_QUE = "Cada uma faz mais gente achar o projeto.";

export default function Obrigado() {
  return (
    <div className="max-w-[720px]">
      <Cabecalho titulo="Obrigado e novidades" sub="O Garimpo é aberto e grátis. Obrigado a cada pessoa que ajuda a manter ele andando." />

      <div className="caixa lista">
        <Linha titulo="Dar uma estrela no GitHub" texto={<Suspense fallback={POR_QUE}>{<Estrelas />}</Suspense>}>
          <Fora href={`https://github.com/${REPO}`}>Dar estrela</Fora>
        </Linha>
        <Linha titulo="Pagar um café" texto="Qualquer valor ajuda a manter o projeto aberto, grátis e recebendo novidades.">
          <Fora href="https://deidegraca.com.br">Pagar café</Fora>
        </Linha>
      </div>

      <section id="novidades" className="mt-8 scroll-mt-6">
        <h2 className="text-[15px]">Novidades</h2>
        <div className="caixa lista mt-2.5">
          {NOVIDADES.map((n) => (
            <article key={n.versao} className="px-4 py-4 sm:px-5">
              <h3 className="text-[15px]">{n.titulo}</h3>
              <p className="text-[13px] text-tinta-3">
                Versão {n.versao}, {new Date(`${n.data}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}
              </p>
              <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-4 text-[14px] text-tinta-2 marker:text-tinta-3">
                {n.itens.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <Suspense fallback={null}>
        <DoGitHub />
      </Suspense>
    </div>
  );
}

function Fora({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="btn btn-linha btn-sm">
      {children} <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
    </a>
  );
}

async function Estrelas() {
  const e = await lerEstrelas();
  if (!e) return POR_QUE;
  return (
    <>
      <span className="num">{e.total.toLocaleString("pt-BR")}</span> até agora. {POR_QUE}
    </>
  );
}

/** Fica por último: chega depois e, assim, não empurra o que já está na tela. */
async function DoGitHub() {
  const [estrelas, atualizacao] = await Promise.all([lerEstrelas(), lerAtualizacao()]);
  return (
    <>
      {atualizacao && atualizacao.novos > 0 && (
        <section className="mt-8">
          <h2 className="text-[15px]">Atualização disponível</h2>
          <div className="caixa mt-2.5 px-4 py-4 text-[14px] sm:px-5">
            <p>
              {atualizacao.novos} {atualizacao.novos === 1 ? "mudança no GitHub ainda não está" : "mudanças no GitHub ainda não estão"} aqui.
            </p>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-4 text-tinta-2 marker:text-tinta-3">
              {atualizacao.commits.map((c) => (
                <li key={c.sha} className="[overflow-wrap:anywhere]">
                  {c.titulo}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-tinta-2">
              Para atualizar, rode <code className="cod">git pull && npm install</code> e reinicie.{" "}
              <a href={atualizacao.url} target="_blank" rel="noreferrer" className="link">
                Ver no GitHub
              </a>
            </p>
          </div>
        </section>
      )}
      {estrelas && estrelas.recentes.length > 0 && (
        <section className="mt-8">
          <h2 className="text-[15px]">Quem deu estrela por último</h2>
          <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1">
            {estrelas.recentes.map((p) => (
              <li key={p.login}>
                <a href={`https://github.com/${p.login}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 text-[14px] hover:underline pointer-coarse:min-h-11">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.avatar} alt="" width={24} height={24} loading="lazy" className="h-6 w-6 rounded-full bg-realce" />
                  {p.login}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
