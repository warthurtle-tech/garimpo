import Link from "next/link";

import { BuscaViva } from "@/components/busca-viva";
import { Atualizar } from "@/components/cliente";
import { FormNegocio, SOBRE_O_CADASTRO } from "@/components/form-negocio";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Quadro, type Cartao } from "@/components/quadro";
import { Cabecalho, quando, Vazio } from "@/components/ui";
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
    <div data-cheia-lg className="flex flex-col lg:h-full lg:min-h-0">
      {criando && <Atualizar segundos={6} />}
      <div className="lg:px-10">
        <Cabecalho
          titulo="Esteira"
          acoes={
            <>
              {(cartoes.length > 0 || q) && <BuscaViva rotulo="Buscar nome ou cidade" className="w-[220px] max-sm:order-last max-sm:w-full" />}
              <Gaveta rotulo="Cadastrar" botao="btn btn-linha" titulo="Cadastrar negócio" descricao={SOBRE_O_CADASTRO}>
                <FormNegocio />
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
