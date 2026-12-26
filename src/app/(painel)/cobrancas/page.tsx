import Link from "next/link";

import { cancelarCobranca, marcarPaga, novaCobranca } from "@/acoes/operacao";
import { BotaoLink, Cabecalho, Campo, Conta, Lista, Numeros, quando, Secao, Vazio } from "@/components/blocos";
import { Copiar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { MenuAcoes } from "@/components/menu-acoes";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Item } from "@/components/ui/item";
import { Textarea } from "@/components/ui/textarea";
import { provedor } from "@/lib/catalogo";
import { ativo, enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { exigirUsuario } from "@/lib/sessao";
import { cobrancaAberta, situacaoCobranca } from "@/lib/situacao";

export const metadata = { title: "Cobranças" };

const diaMes = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

const buscar = () => db.cobranca.findMany({ orderBy: { criadoEm: "desc" }, take: 100, include: { negocio: { select: { id: true, nome: true } } } });
type Cobranca = Awaited<ReturnType<typeof buscar>>[number];

export default async function Cobrancas() {
  await exigirUsuario();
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
    <Gaveta rotulo="Nova cobrança" titulo="Nova cobrança" descricao={`O cliente paga pelo ${provedor("checkout", checkout.id)?.nome ?? checkout.id}.`}>
      <Form acao={novaCobranca} fecharAoSalvar>
        <Campo rotulo="O que está cobrando">
          <Input name="titulo" placeholder="Ex.: site e domínio por um ano" required />
        </Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Valor (R$)">
            <Input name="valor" className="tabular-nums" inputMode="decimal" placeholder="497,00" required />
          </Campo>
          <Campo rotulo="Vale por (dias)">
            <Input name="validade" type="number" min={1} max={90} defaultValue={7} className="tabular-nums" />
          </Campo>
        </div>
        <Campo rotulo="Nome do cliente">
          <Input name="nomeCliente" autoComplete="off" />
        </Campo>
        <Campo rotulo="E-mail do cliente (opcional)" dica={checkout.id === "mercadopago" ? "O Mercado Pago pede um e-mail no Pix. Sem ele, o cliente digita na hora de pagar." : undefined}>
          <Input name="email" type="email" autoComplete="off" />
        </Campo>
        <Campo rotulo="Detalhes para o cliente ler (opcional)">
          <Textarea name="descricao" className="min-h-20" />
        </Campo>
        <Enviar pendente="Gerando…">Gerar link de pagamento</Enviar>
      </Form>
    </Gaveta>
  ) : (
    <BotaoLink href="/conexoes?g=checkout">Escolher como receber</BotaoLink>
  );

  return (
    <>
      <Cabecalho titulo="Cobranças" sub={checkout ? undefined : "Para gerar links de pagamento, escolha por onde você recebe: Mercado Pago, Stripe, Asaas ou Pix direto."} acoes={lista.length ? acao : undefined} />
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
          <div className="flex flex-col gap-8">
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
    <Secao
      titulo={
        <>
          {titulo} <Conta>{lista.length}</Conta>
        </>
      }
    >
      <Lista>
        {lista.map((c) => {
          const s = situacaoCobranca(c, agora);
          const quem = c.negocio?.nome ?? c.nomeCliente ?? c.titulo;
          const link = `${base}/pagar/${c.token}`;
          const aberta = cobrancaAberta(c, agora);
          const encerrada = c.status === "PAGA" || c.status === "CANCELADA";
          const data = aberta ? `vale até ${diaMes(c.expiraEm)}` : c.status === "PAGA" ? `paga ${quando(c.pagaEm ?? c.criadoEm)}` : `feita ${quando(c.criadoEm)}`;
          return (
            <Item key={c.id} variant="row" role="listitem" className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 lg:grid-cols-[minmax(0,1fr)_110px_110px_150px]">
              {c.negocio ? (
                <Link href={`/negocios/${c.negocio.id}`} className="w-fit font-medium wrap-anywhere underline-offset-4 hover:underline pointer-coarse:-my-2 pointer-coarse:py-2">
                  {quem}
                </Link>
              ) : (
                <p className="font-medium wrap-anywhere">{quem}</p>
              )}
              <p className="self-start text-right font-medium tabular-nums lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:self-center">{brl(c.valor)}</p>
              <p className="wrap-anywhere text-muted-foreground max-lg:col-span-2 lg:row-start-2">{[quem !== c.titulo && c.titulo, data, c.agenteNome && `por ${c.agenteNome}`].filter(Boolean).join(" · ")}</p>
              <Badge variant={s.tom} className="justify-self-start max-lg:mt-1.5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
                {s.texto}
              </Badge>
              <div className="flex items-center justify-end gap-1.5 max-lg:mt-1.5 lg:col-start-4 lg:row-span-2 lg:row-start-1">
                {aberta && <Copiar texto={link} rotulo="Copiar link" />}
                <MenuAcoes
                  nome={`Mais ações da cobrança de ${quem}`}
                  variant="ghost"
                  size="icon-sm"
                  itens={[
                    { rotulo: "Abrir página de pagamento", href: link, novaAba: true },
                    !encerrada && {
                      rotulo: "Marcar como paga",
                      acao: marcarPaga.bind(null, c.id),
                      confirmar: {
                        titulo: `Marcar ${brl(c.valor)} como recebido?`,
                        aviso: c.negocio ? `Use quando ${c.negocio.nome} pagou por fora do link. O valor entra em Recebido e o negócio passa para Fechado.` : "Use quando o cliente pagou por fora do link. O valor entra em Recebido.",
                        sim: "Marcar como paga",
                        perigo: false,
                      },
                    },
                    !encerrada && {
                      rotulo: "Cancelar cobrança",
                      acao: cancelarCobranca.bind(null, c.id),
                      confirmar: { titulo: `Cancelar a cobrança de ${brl(c.valor)}?`, aviso: c.provedor === "pix_manual" ? `A página do link de ${quem} fecha, mas um Pix já copiado ainda pode ser pago: confira o extrato. Para cobrar de novo, gere outro.` : `O link de ${quem} é fechado. Para cobrar de novo, gere outro.`, sim: "Cancelar cobrança" },
                    },
                  ]}
                />
              </div>
            </Item>
          );
        })}
      </Lista>
    </Secao>
  );
}
