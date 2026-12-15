import { MoreHorizontal } from "lucide-react";
import Link from "next/link";

import { cancelarCobranca, marcarPaga, novaCobranca } from "@/acoes/operacao";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { MenuAcoes } from "@/components/menu-acoes";
import { Cabecalho, Campo, Numeros, quando, Vazio } from "@/components/ui";
import { provedor } from "@/lib/catalogo";
import { ativo, enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { cobrancaAberta, situacaoCobranca } from "@/lib/situacao";

export const metadata = { title: "Cobranças" };

const diaMes = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

const buscar = () => db.cobranca.findMany({ orderBy: { criadoEm: "desc" }, take: 100, include: { negocio: { select: { id: true, nome: true } } } });
type Cobranca = Awaited<ReturnType<typeof buscar>>[number];

export default async function Cobrancas() {
  const agora = new Date();
  const [lista, checkout, base, pagas, abertas, total] = await Promise.all([
    buscar(),
    ativo("checkout"),
    enderecoPublico(),
    db.cobranca.aggregate({ where: { status: "PAGA" }, _sum: { valor: true }, _count: { _all: true } }),
    db.cobranca.aggregate({ where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: agora } }, _sum: { valor: true }, _count: { _all: true } }),
    db.cobranca.count(),
  ]);
  const emAberto = lista.filter((c) => cobrancaAberta(c, agora));
  const outras = lista.filter((c) => !cobrancaAberta(c, agora));
  const acao = checkout ? (
    <Gaveta rotulo="Nova cobrança" icone={null} titulo="Nova cobrança" descricao={`O cliente paga pelo ${provedor("checkout", checkout.id)?.nome ?? checkout.id}.`}>
      <Form acao={novaCobranca} fecharAoSalvar className="flex flex-col gap-4">
        <Campo rotulo="O que está cobrando">
          <input name="titulo" className="campo" placeholder="Ex.: site e domínio por um ano" required />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Valor (R$)">
            <input name="valor" className="campo num" inputMode="decimal" placeholder="497,00" required />
          </Campo>
          <Campo rotulo="Vale por (dias)">
            <input name="validade" type="number" min={1} max={90} defaultValue={7} className="campo num" />
          </Campo>
        </div>
        <Campo rotulo="Nome do cliente">
          <input name="nomeCliente" className="campo" autoComplete="off" />
        </Campo>
        <Campo rotulo="E-mail do cliente (opcional)" dica={checkout.id === "mercadopago" ? "O Mercado Pago pede um e-mail no Pix. Sem ele, o cliente digita na hora de pagar." : undefined}>
          <input name="email" type="email" className="campo" autoComplete="off" />
        </Campo>
        <Campo rotulo="Detalhes para o cliente ler (opcional)">
          <textarea name="descricao" rows={3} className="campo" />
        </Campo>
        <div>
          <Enviar pendente="Gerando…">Gerar link de pagamento</Enviar>
        </div>
      </Form>
    </Gaveta>
  ) : (
    <Link href="/conexoes?g=checkout" className="btn btn-acao">
      Escolher como receber
    </Link>
  );

  return (
    <>
      <Cabecalho titulo="Cobranças" sub={checkout ? undefined : "Para gerar links de pagamento, escolha por onde você recebe: Mercado Pago, Stripe, Asaas ou Pix direto."} acoes={lista.length || checkout ? acao : undefined} />
      {lista.length ? (
        <>
          <Numeros
            className="mb-6"
            itens={[
              { rotulo: "Recebido", valor: brl(pagas._sum.valor), apoio: pagas._count._all === 1 ? "1 pagamento" : `${pagas._count._all} pagamentos` },
              { rotulo: "Em aberto", valor: brl(abertas._sum.valor), apoio: abertas._count._all === 1 ? "1 cobrança" : `${abertas._count._all} cobranças` },
              { rotulo: "Cobranças pagas", valor: `${total ? Math.round((pagas._count._all / total) * 100) : 0}%`, apoio: `${pagas._count._all} de ${total}` },
            ]}
          />
          <div className="space-y-6">
            <Grupo titulo="Em aberto" lista={emAberto} base={base} agora={agora} />
            <Grupo titulo="Encerradas" lista={outras} base={base} agora={agora} />
          </div>
        </>
      ) : (
        <Vazio titulo="Nenhuma cobrança ainda" texto="Você manda o link, o cliente paga por Pix ou cartão e o negócio passa para Fechado sozinho." acao={acao} />
      )}
    </>
  );
}

function Grupo({ titulo, lista, base, agora }: { titulo: string; lista: Cobranca[]; base: string; agora: Date }) {
  if (!lista.length) return null;
  return (
    <section>
      <h2 className="mb-2 text-[15px]">
        {titulo} <span className="num font-normal text-tinta-3">{lista.length}</span>
      </h2>
      <ul className="caixa lista">
        {lista.map((c) => {
          const s = situacaoCobranca(c, agora);
          const quem = c.negocio?.nome ?? c.nomeCliente ?? c.titulo;
          const link = `${base}/pagar/${c.token}`;
          const aberta = cobrancaAberta(c, agora);
          const encerrada = c.status === "PAGA" || c.status === "CANCELADA";
          const data = aberta ? `vale até ${diaMes(c.expiraEm)}` : c.status === "PAGA" ? `paga ${quando(c.pagaEm ?? c.criadoEm)}` : `feita ${quando(c.criadoEm)}`;
          return (
            <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(0,1fr)_160px_110px_150px]">
              {c.negocio ? (
                <Link href={`/negocios/${c.negocio.id}`} className="text-[15px] font-medium [overflow-wrap:anywhere] hover:underline">
                  {quem}
                </Link>
              ) : (
                <p className="text-[15px] font-medium [overflow-wrap:anywhere]">{quem}</p>
              )}
              <p className="num self-start text-right text-[15px] font-medium lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:self-center">{brl(c.valor)}</p>
              <p className="text-[13px] text-tinta-3 [overflow-wrap:anywhere] max-lg:col-span-2 lg:row-start-2">
                {[quem !== c.titulo && c.titulo, data, c.agenteNome && `por ${c.agenteNome}`].filter(Boolean).join(" · ")}
              </p>
              <span className={`selo justify-self-start max-lg:mt-1.5 lg:col-start-2 lg:row-span-2 lg:row-start-1 ${s.classe}`}>{s.texto}</span>
              <div className="flex items-center justify-end gap-1.5 max-lg:-mr-2 max-lg:mt-1.5 lg:col-start-4 lg:row-span-2 lg:row-start-1">
                {aberta && <Copiar texto={link} rotulo="Copiar link" />}
                <MenuAcoes rotulo={<MoreHorizontal className="h-4 w-4" aria-hidden />} nome={`Mais ações da cobrança de ${quem}`} botao="btn btn-fantasma btn-sm btn-icone">
                  <a href={link} target="_blank" rel="noreferrer">
                    Abrir página de pagamento
                  </a>
                  {!encerrada && (
                    <>
                      <form action={marcarPaga.bind(null, c.id)}>
                        <Confirmar
                          titulo={`Marcar ${brl(c.valor)} como recebido?`}
                          aviso={c.negocio ? `Use quando ${c.negocio.nome} pagou por fora do link. O valor entra em Recebido e o negócio passa para Fechado.` : "Use quando o cliente pagou por fora do link. O valor entra em Recebido."}
                          sim="Marcar como paga"
                          className=""
                          perigo={false}
                        >
                          Marcar como paga
                        </Confirmar>
                      </form>
                      <form action={cancelarCobranca.bind(null, c.id)}>
                        <Confirmar titulo={`Cancelar a cobrança de ${brl(c.valor)}?`} aviso={`O link de ${quem} para de receber. Para cobrar de novo, gere outro.`} sim="Cancelar cobrança" className="text-erro">
                          Cancelar cobrança
                        </Confirmar>
                      </form>
                    </>
                  )}
                </MenuAcoes>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
