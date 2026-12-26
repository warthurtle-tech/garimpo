import { ArrowUpRightIcon } from "lucide-react";
import { Suspense } from "react";

import { BotaoLink, Cabecalho, Linha, Lista, Secao } from "@/components/blocos";
import { Cod } from "@/components/codigo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { lerAtualizacao, lerEstrelas, REPO } from "@/lib/comunidade";
import { NOVIDADES } from "@/lib/novidades";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Obrigado e novidades" };
export const dynamic = "force-dynamic";

const POR_QUE = "Cada uma faz mais gente achar o projeto.";
const TOPICOS = "flex list-disc flex-col gap-1.5 pl-4 marker:text-muted-foreground";

export default async function Obrigado() {
  await exigirUsuario();
  return (
    <div className="max-w-180">
      <Cabecalho titulo="Obrigado e novidades" sub="O Garimpo é aberto e grátis. Obrigado a cada pessoa que ajuda a manter ele andando." />

      <Lista>
        <Linha titulo="Dar uma estrela no GitHub" texto={<Suspense fallback={POR_QUE}>{<Estrelas />}</Suspense>}>
          <Fora href={`https://github.com/${REPO}`}>Dar estrela</Fora>
        </Linha>
        <Linha titulo="Pagar um café" texto="Qualquer valor ajuda a manter o projeto aberto, grátis e recebendo novidades.">
          <Fora href="https://deidegraca.com.br">Pagar café</Fora>
        </Linha>
      </Lista>

      <Secao titulo="Novidades" id="novidades" className="mt-8 scroll-mt-6">
        {NOVIDADES.map((n) => (
          <Card key={n.versao}>
            <CardHeader className="gap-0">
              <CardTitle render={<h3 />}>{n.titulo}</CardTitle>
              <CardDescription>
                Versão {n.versao}, {new Date(`${n.data}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className={TOPICOS}>
                {n.itens.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </Secao>

      <Suspense fallback={null}>
        <DoGitHub />
      </Suspense>
    </div>
  );
}

function Fora({ href, children }: { href: string; children: string }) {
  return (
    <BotaoLink href={href} novaAba variant="outline" size="sm">
      {children}
      <ArrowUpRightIcon data-icon="inline-end" aria-hidden />
    </BotaoLink>
  );
}

async function Estrelas() {
  const e = await lerEstrelas();
  if (!e) return POR_QUE;
  return (
    <>
      <span className="tabular-nums">{e.total.toLocaleString("pt-BR")}</span> até agora. {POR_QUE}
    </>
  );
}

/** Fica por último: chega depois e, assim, não empurra o que já está na tela. */
async function DoGitHub() {
  const [estrelas, atualizacao] = await Promise.all([lerEstrelas(), lerAtualizacao()]);
  return (
    <>
      {atualizacao && atualizacao.novos > 0 && (
        <Secao className="mt-8" titulo="Atualização disponível" sub={`${atualizacao.novos} ${atualizacao.novos === 1 ? "mudança no GitHub ainda não está" : "mudanças no GitHub ainda não estão"} aqui.`}>
          <Card>
            <CardContent>
              <ul className={TOPICOS}>
                {atualizacao.commits.map((c) => (
                  <li key={c.sha} className="wrap-anywhere">
                    {c.titulo}
                  </li>
                ))}
              </ul>
              <p>
                Para atualizar, rode <Cod>git pull && npm install && npm run build</Cod> e reinicie.{" "}
                <a href={atualizacao.url} target="_blank" rel="noreferrer" className="link">
                  Ver no GitHub
                </a>
              </p>
            </CardContent>
          </Card>
        </Secao>
      )}
      {estrelas && estrelas.recentes.length > 0 && (
        <Secao className="mt-8" titulo="Quem deu estrela por último">
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {estrelas.recentes.map((p) => (
              <li key={p.login}>
                <a href={`https://github.com/${p.login}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 underline-offset-4 hover:underline pointer-coarse:min-h-11">
                  <Avatar size="sm" aria-hidden>
                    <AvatarImage src={p.avatar} alt="" />
                    <AvatarFallback>{p.login[0]?.toUpperCase()}</AvatarFallback>
                  </Avatar>
                  {p.login}
                </a>
              </li>
            ))}
          </ul>
        </Secao>
      )}
    </>
  );
}
