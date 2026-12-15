import { CampoCidade } from "@/components/campo-cidade";
import Link from "next/link";

import { novoNegocio } from "@/acoes/operacao";
import { BuscaViva } from "@/components/busca-viva";
import { Atualizar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Quadro, type Cartao } from "@/components/quadro";
import { Cabecalho, Campo, quando, Vazio } from "@/components/ui";
import { db } from "@/lib/db";
import type { StatusSite } from "@/lib/briefing";
import { brl, NOME_MOTIVO, type Motivo } from "@/lib/etapas";
import { iaLigada } from "@/lib/ia/modelo";
import { retomarFila } from "@/lib/sites/fila";
import { situacaoSites } from "@/lib/sites/montador";

export const metadata = { title: "Esteira" };
// Os sites pedidos em lote são montados depois da resposta (só conta em hospedagem com limite de tempo).
export const maxDuration = 300;

export default async function Esteira({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  await retomarFila();
  const sites = await situacaoSites(!!(await iaLigada()));
  const negocios = await db.negocio.findMany({
    where: q ? { OR: [{ nome: { contains: q } }, { cidade: { contains: q } }, { categoria: { contains: q } }] } : {},
    orderBy: [{ etapaEm: "desc" }],
    take: 600,
    select: {
      id: true,
      nome: true,
      cidade: true,
      etapa: true,
      etapaEm: true,
      criadoEm: true,
      valorFechado: true,
      motivoDescarte: true,
      semWhatsapp: true,
      conversaPausada: true,
      whatsapp: true,
      briefing: { select: { revisadoEm: true, siteStatus: true, siteErro: true } },
      previas: { where: { aConferir: true, status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "desc" }, take: 1, select: { id: true, slug: true } },
      eventos: { orderBy: { criadoEm: "desc" }, take: 1, where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA", "NOTA"] } }, select: { texto: true } },
    },
  });
  const cartoes: Cartao[] = negocios.map((n) => ({
    id: n.id,
    nome: n.nome,
    cidade: n.cidade,
    etapa: n.etapa,
    ultimo: n.eventos[0]?.texto ?? null,
    quando: quando(n.etapaEm ?? n.criadoEm),
    briefing: n.briefing ? { revisado: !!n.briefing.revisadoEm, site: n.briefing.siteStatus as StatusSite, erro: n.briefing.siteErro } : null,
    aprovar: n.previas[0] ?? null,
    valor: n.valorFechado ? brl(n.valorFechado) : null,
    alerta: n.etapa === "DESCARTADO" ? (NOME_MOTIVO[n.motivoDescarte as Motivo] ?? null) : !n.whatsapp ? "Sem WhatsApp cadastrado" : n.semWhatsapp ? "Número sem WhatsApp" : n.conversaPausada ? "Conversa parada" : null,
  }));
  const criando = cartoes.some((c) => c.briefing?.site === "na_fila" || c.briefing?.site === "gerando");
  return (
    <div data-quadro className="flex flex-col lg:h-full lg:min-h-0">
      {criando && <Atualizar segundos={6} />}
      <div className="lg:px-10">
      <Cabecalho
        titulo="Esteira"
        acoes={
          <>
            <BuscaViva rotulo="Buscar nome ou cidade" className="w-[220px] max-sm:order-last max-sm:w-full" />
            <Gaveta rotulo="Cadastrar" botao="btn btn-linha" titulo="Cadastrar negócio" descricao="Se já existir um com o mesmo WhatsApp, você cai nele em vez de duplicar.">
              <Form acao={novoNegocio} className="flex flex-col gap-4">
                <Campo rotulo="Nome do negócio">
                  <input name="nome" className="campo" required />
                </Campo>
                <Campo rotulo="WhatsApp" dica="DDD + número. Fora do Brasil, com + e o código do país.">
                  <input name="whatsapp" className="campo num" inputMode="tel" />
                </Campo>
                <div className="grid grid-cols-2 gap-3">
                  <Campo rotulo="Cidade">
                    <CampoCidade />
                  </Campo>
                  <Campo rotulo="Categoria">
                    <input name="categoria" className="campo" />
                  </Campo>
                </div>
                <Campo rotulo="Instagram">
                  <input name="instagram" className="campo" placeholder="@" />
                </Campo>
                <Campo rotulo="Observações">
                  <textarea name="observacoes" rows={3} className="campo" />
                </Campo>
                <Enviar className="btn btn-acao btn-lg">Cadastrar</Enviar>
              </Form>
            </Gaveta>
            <Link href="/rastro" className="btn btn-acao">
              <Icone nome="busca" /> Buscar no Maps
            </Link>
          </>
        }
      />
      </div>
      {cartoes.length ? (
        <Quadro cartoes={cartoes} sites={sites} />
      ) : (
        <div className="lg:px-10">
          {q ? (
            <Vazio titulo={`Nada encontrado com "${q}"`} texto="A busca olha nome, cidade e ramo." />
          ) : (
            <Vazio titulo="A esteira está vazia" texto="Os negócios que você buscar no Maps ou cadastrar aparecem aqui e andam sozinhos de etapa em etapa." />
          )}
        </div>
      )}
    </div>
  );
}
