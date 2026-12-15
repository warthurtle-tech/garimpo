import { MoreHorizontal } from "lucide-react";
import type { ReactNode } from "react";

import { alternarItemLista, apagarItemLista, novoItemLista } from "@/acoes/material";
import { BuscaViva } from "@/components/busca-viva";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { MenuAcoes } from "@/components/menu-acoes";
import { Testador } from "@/components/testador";
import { Cabecalho, Campo, Vazio } from "@/components/ui";
import { db } from "@/lib/db";
import { semAcento } from "@/lib/texto";

export const metadata = { title: "Lista negra" };

type Item = { id: string; termo: string; tipo: string; substituicao: string | null; motivo: string | null; ativo: boolean };

export default async function ListaNegra({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const itens: Item[] = await db.itemListaNegra.findMany({ orderBy: [{ ativo: "desc" }, { criadoEm: "asc" }] });
  const busca = semAcento(q.trim());
  const achados = busca ? itens.filter((i) => semAcento(`${i.termo} ${i.substituicao ?? ""} ${i.motivo ?? ""}`).includes(busca)) : itens;
  const de = (...tipos: string[]) => achados.filter((i) => tipos.includes(i.tipo));
  const [palavras, regras, padroes] = [de("PALAVRA", "FRASE"), de("REGRA"), de("REGEX")];

  return (
    <div className="max-w-[720px]">
      <Cabecalho
        titulo="Lista negra"
        sub="O que nunca pode sair numa mensagem. O bot escreve de novo antes de mandar; você recebe um aviso."
        acoes={
          <>
            {itens.length > 0 && (
              <Gaveta rotulo="Testar mensagem" botao="btn btn-linha" icone={null} titulo="Testar uma mensagem">
                <Testador itens={itens.filter((i) => i.ativo)} />
              </Gaveta>
            )}
            <Adicionar />
          </>
        }
      />

      {(itens.length > 10 || busca) && <BuscaViva rotulo="Buscar na lista" className="mb-6" />}

      {!itens.length ? (
        <Vazio titulo="A lista está vazia" texto="Coloque aqui as palavras que deixam a mensagem com cara de robô ou de propaganda." />
      ) : !achados.length ? (
        <Vazio titulo={`Nada com "${q.trim()}"`} />
      ) : (
        <>
          {palavras.length > 0 && (
            <Grupo titulo="Palavras e frases" quantos={palavras.length}>
              {palavras.map((i) => (
                <Linha key={i.id} i={i} titulo={i.termo} apoio={[i.substituicao !== null && (i.substituicao ? `Trocar por "${i.substituicao}"` : "Tirar do texto"), i.motivo]} />
              ))}
            </Grupo>
          )}
          {regras.length > 0 && (
            <Grupo titulo="Regras de escrita" quantos={regras.length} sub="A IA lê antes de escrever. Não seguram mensagem.">
              {regras.map((i) => (
                <Linha key={i.id} i={i} titulo={i.termo} apoio={[i.motivo]} />
              ))}
            </Grupo>
          )}
          {padroes.length > 0 && (
            <Grupo titulo="Padrões" quantos={padroes.length} sub="Seguram textos parecidos, não só a palavra exata.">
              {padroes.map((i) => (
                <Linha key={i.id} i={i} titulo={i.motivo ?? i.termo} apoio={[i.motivo && <code className="cod">{i.termo}</code>]} />
              ))}
            </Grupo>
          )}
        </>
      )}
    </div>
  );
}

function Grupo({ titulo, quantos, sub, children }: { titulo: string; quantos: number; sub?: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-[15px]">
        {titulo} <span className="num font-normal text-tinta-3">{quantos}</span>
      </h2>
      {sub && <p className="text-[13px] text-tinta-3">{sub}</p>}
      <ul className="caixa lista mt-2.5">{children}</ul>
    </section>
  );
}

function Linha({ i, titulo, apoio }: { i: Item; titulo: string; apoio: ReactNode[] }) {
  const linhas = apoio.filter(Boolean);
  return (
    <li className="flex items-center gap-3 py-2.5 pl-4 pr-2 sm:pl-5">
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] ${i.ativo ? "" : "text-tinta-3"}`}>
          {titulo}
          {!i.ativo && <span className="selo">Pausado</span>}
        </p>
        {linhas.map((x, k) => (
          <p key={k} className="text-[13px] text-tinta-3">
            {x}
          </p>
        ))}
      </div>
      <MenuAcoes rotulo={<MoreHorizontal className="h-4 w-4" />} nome={`Ações: ${titulo}`} botao="btn btn-fantasma btn-icone">
        <form action={alternarItemLista.bind(null, i.id, !i.ativo)}>
          <button>{i.ativo ? "Pausar" : "Voltar a usar"}</button>
        </form>
        <form action={apagarItemLista.bind(null, i.id)}>
          <Confirmar titulo={`Apagar "${i.termo}" da lista?`} aviso={i.tipo === "REGRA" ? "A IA deixa de seguir esta regra." : "Mensagens com isso voltam a poder sair."} sim="Apagar" className="text-erro">
            Apagar
          </Confirmar>
        </form>
      </MenuAcoes>
    </li>
  );
}

const TIPOS = [
  { id: "PALAVRA", nome: "Palavra ou frase" },
  { id: "REGRA", nome: "Regra de escrita" },
  { id: "REGEX", nome: "Padrão" },
];

/** O tipo escolhido muda o nome e a dica do campo (só CSS: um input marcado mostra ou esconde). */
function Adicionar() {
  return (
    <Gaveta rotulo="Adicionar" titulo="Adicionar à lista negra" descricao="Vale na hora.">
      <Form acao={novoItemLista} limparAoSalvar fecharAoSalvar className="group/termo flex flex-col gap-4">
        <fieldset>
          <legend className="mb-1.5 text-[14px] font-medium">O que é</legend>
          <div className="segmento">
            {TIPOS.map((t) => (
              <label key={t.id} className="relative">
                <input type="radio" name="tipo" value={t.id} defaultChecked={t.id === "PALAVRA"} className="absolute inset-0 cursor-pointer opacity-0" />
                {t.nome}
              </label>
            ))}
          </div>
        </fieldset>
        <Campo
          rotulo={
            <>
              <span className="hidden group-has-[[value=PALAVRA]:checked]/termo:inline">Palavra ou frase que não pode sair</span>
              <span className="hidden group-has-[[value=REGRA]:checked]/termo:inline">O que a IA deve seguir</span>
              <span className="hidden group-has-[[value=REGEX]:checked]/termo:inline">Expressão regular</span>
            </>
          }
          dica={
            <>
              <span className="hidden group-has-[[value=PALAVRA]:checked]/termo:inline">Maiúsculas e acentos não importam.</span>
              <span className="hidden group-has-[[value=REGRA]:checked]/termo:inline">Ex.: nunca prometa resultado com número.</span>
              <span className="hidden group-has-[[value=REGEX]:checked]/termo:inline">Para quem programa: pega textos parecidos.</span>
            </>
          }
        >
          <input name="termo" className="campo" maxLength={500} required autoComplete="off" />
        </Campo>
        <div className="hidden group-has-[[value=PALAVRA]:checked]/termo:block">
          <Campo rotulo="Trocar por (opcional)" dica="Aparece como sugestão no aviso.">
            <input name="substituicao" className="campo" maxLength={200} autoComplete="off" />
          </Campo>
        </div>
        <Campo rotulo="Por quê (opcional)">
          <input name="motivo" className="campo" maxLength={300} placeholder="Ex.: parece propaganda" />
        </Campo>
        <Enviar className="btn btn-acao btn-lg">Adicionar</Enviar>
      </Form>
    </Gaveta>
  );
}
