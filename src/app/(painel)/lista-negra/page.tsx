import type { ReactNode } from "react";

import { alternarItemLista, apagarItemLista } from "@/acoes/material";
import { Cabecalho, Conta, Linha, Lista, Secao, Vazio } from "@/components/blocos";
import { BuscaViva } from "@/components/busca-viva";
import { Cod } from "@/components/codigo";
import { Gaveta } from "@/components/gaveta";
import { MenuAcoes } from "@/components/menu-acoes";
import { NovoTermo } from "@/components/novo-termo";
import { Testador } from "@/components/testador";
import { Badge } from "@/components/ui/badge";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";
import { semAcento } from "@/lib/texto";

export const metadata = { title: "Lista negra" };

type Item = { id: string; termo: string; tipo: string; substituicao: string | null; motivo: string | null; ativo: boolean };

export default async function ListaNegra({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await exigirUsuario();
  const { q = "" } = await searchParams;
  const itens: Item[] = await db.itemListaNegra.findMany({ orderBy: [{ ativo: "desc" }, { criadoEm: "asc" }] });
  const busca = semAcento(q.trim());
  const achados = busca ? itens.filter((i) => semAcento(`${i.termo} ${i.substituicao ?? ""} ${i.motivo ?? ""}`).includes(busca)) : itens;
  const de = (...tipos: string[]) => achados.filter((i) => tipos.includes(i.tipo));
  const [palavras, regras, padroes] = [de("PALAVRA", "FRASE"), de("REGRA"), de("REGEX")];

  return (
    <div className="max-w-180">
      <Cabecalho
        titulo="Lista negra"
        sub="O que nunca pode sair numa mensagem. O bot escreve de novo antes de mandar; você recebe um aviso."
        acoes={
          <>
            {itens.length > 0 && (
              <Gaveta rotulo="Testar mensagem" variant="outline" titulo="Testar uma mensagem">
                <Testador itens={itens.filter((i) => i.ativo)} />
              </Gaveta>
            )}
            <Gaveta rotulo="Adicionar" titulo="Adicionar à lista negra" descricao="Vale na hora.">
              <NovoTermo />
            </Gaveta>
          </>
        }
      />

      {(itens.length > 10 || busca) && <BuscaViva rotulo="Buscar na lista" className="mb-6" />}

      {!itens.length ? (
        <Vazio titulo="A lista está vazia" texto="Coloque aqui as palavras que deixam a mensagem com cara de robô ou de propaganda." />
      ) : !achados.length ? (
        <Vazio titulo={`Nada com "${q.trim()}"`} />
      ) : (
        <div className="flex flex-col gap-8">
          {palavras.length > 0 && (
            <Grupo titulo="Palavras e frases" quantos={palavras.length}>
              {palavras.map((i) => (
                <Termo key={i.id} i={i} titulo={i.termo} apoio={[i.substituicao !== null && (i.substituicao ? `Trocar por "${i.substituicao}"` : "Tirar do texto"), i.motivo]} />
              ))}
            </Grupo>
          )}
          {regras.length > 0 && (
            <Grupo titulo="Regras de escrita" quantos={regras.length} sub="A IA lê antes de escrever. Não seguram mensagem.">
              {regras.map((i) => (
                <Termo key={i.id} i={i} titulo={i.termo} apoio={[i.motivo]} />
              ))}
            </Grupo>
          )}
          {padroes.length > 0 && (
            <Grupo titulo="Padrões" quantos={padroes.length} sub="Seguram textos parecidos, não só a palavra exata.">
              {padroes.map((i) => (
                <Termo key={i.id} i={i} titulo={i.motivo ?? i.termo} apoio={[i.motivo && <Cod key="termo">{i.termo}</Cod>]} />
              ))}
            </Grupo>
          )}
        </div>
      )}
    </div>
  );
}

function Grupo({ titulo, quantos, sub, children }: { titulo: string; quantos: number; sub?: string; children: ReactNode }) {
  return (
    <Secao
      titulo={
        <>
          {titulo} <Conta>{quantos}</Conta>
        </>
      }
      sub={sub}
    >
      <Lista>{children}</Lista>
    </Secao>
  );
}

function Termo({ i, titulo, apoio }: { i: Item; titulo: string; apoio: ReactNode[] }) {
  const linhas = apoio.filter(Boolean);
  return (
    <Linha
      className="py-2.5"
      titulo={<span className={i.ativo ? "font-normal" : "font-normal text-muted-foreground"}>{titulo}</span>}
      selo={!i.ativo && <Badge variant="secondary">Pausado</Badge>}
      texto={
        linhas.length > 0 &&
        linhas.map((x, k) => (
          <span key={k} className="block">
            {x}
          </span>
        ))
      }
    >
      <MenuAcoes
        nome={`Ações: ${titulo}`}
        variant="ghost"
        itens={[
          { rotulo: i.ativo ? "Pausar" : "Voltar a usar", acao: alternarItemLista.bind(null, i.id, !i.ativo) },
          {
            rotulo: "Apagar",
            acao: apagarItemLista.bind(null, i.id),
            confirmar: { titulo: `Apagar "${i.termo}" da lista?`, aviso: i.tipo === "REGRA" ? "A IA deixa de seguir esta regra." : "Mensagens com isso voltam a poder sair.", sim: "Apagar" },
          },
        ]}
      />
    </Linha>
  );
}
