import { CircleCheck } from "lucide-react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";

import { Atualizar } from "@/components/cliente";
import { PixMercadoPago, PixParaPagar } from "@/components/pix-mp";
import { conferirPagamento } from "@/lib/checkout";
import { configGeral } from "@/lib/config";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";

export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "Pagamento" }, robots: { index: false } };

const FUSO = "America/Sao_Paulo";
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: FUSO });

export default async function Pagar({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ payment_id?: string; collection_id?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  let c = await db.cobranca.findUnique({ where: { token } });
  if (!c) notFound();
  if ((c.status === "ABERTA" || c.status === "PENDENTE") && c.provedor !== "pix_manual") {
    await conferirPagamento(c.id, { pagamentoId: sp.payment_id ?? sp.collection_id });
    c = (await db.cobranca.findUnique({ where: { token } }))!;
  }
  const { nomeSistema } = await configGeral();
  const paga = c.status === "PAGA";
  const vencida = !paga && c.status !== "CANCELADA" && c.expiraEm < new Date();
  const aberta = !vencida && (c.status === "ABERTA" || c.status === "PENDENTE");
  const qrManual = aberta && c.provedor === "pix_manual" && c.pixCopiaCola ? await QRCode.toDataURL(c.pixCopiaCola, { margin: 1, width: 440 }) : null;

  return (
    <div className="flex min-h-[100dvh] flex-col items-center px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(24px,env(safe-area-inset-top))] sm:justify-center">
      {aberta && c.provedor !== "pix_manual" && <Atualizar segundos={6} />}
      <main className="caixa w-full max-w-[400px]">
        <div className="border-b border-linha px-5 py-5">
          <h1 className="text-[17px] leading-6 [overflow-wrap:anywhere]">{c.titulo}</h1>
          {c.descricao && <p className="mt-1 whitespace-pre-line text-[14px] text-tinta-2 [overflow-wrap:anywhere]">{c.descricao}</p>}
          <p className="num mt-3 text-[32px] font-medium leading-10 max-[359px]:text-[26px]">{brl(c.valor)}</p>
          <div className="text-[13px] text-tinta-3 [overflow-wrap:anywhere]">
            {c.nomeCliente && <p>Para {c.nomeCliente}</p>}
            {aberta && <p>Vale até {dia(c.expiraEm)}</p>}
          </div>
        </div>
        <div className="px-5 py-5">
          {paga ? (
            <div className="flex items-start gap-3">
              <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-ok" strokeWidth={1.8} aria-hidden />
              <div>
                <p className="font-medium">Pagamento confirmado</p>
                <p className="text-[14px] text-tinta-2">{c.pagaEm ? `Recebido em ${dia(c.pagaEm)}. ` : ""}Pode fechar esta página.</p>
              </div>
            </div>
          ) : !aberta ? (
            <div>
              <p className="font-medium">{vencida ? `Este link venceu em ${dia(c.expiraEm)}` : "Este link foi cancelado"}</p>
              <p className="text-[14px] text-tinta-2">Peça um novo para quem enviou.</p>
            </div>
          ) : c.provedor === "mercadopago" ? (
            <PixMercadoPago token={c.token} email={c.email} cartao={c.urlPagamento} />
          ) : c.provedor === "pix_manual" && c.pixCopiaCola ? (
            <PixParaPagar codigo={c.pixCopiaCola} qr={qrManual} depois="Depois de pagar, mande o comprovante para quem enviou este link." />
          ) : c.urlPagamento ? (
            <a href={c.urlPagamento} className="btn btn-acao btn-lg w-full">
              Ir para o pagamento
            </a>
          ) : (
            <p className="text-[14px] text-erro">Este link está sem forma de pagamento. Avise quem enviou.</p>
          )}
        </div>
      </main>
      <p className="mt-4 max-w-[400px] text-center text-[13px] text-tinta-3 [overflow-wrap:anywhere]">Cobrança enviada por {nomeSistema}</p>
    </div>
  );
}
