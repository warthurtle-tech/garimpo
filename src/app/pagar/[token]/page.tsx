import { CircleCheckIcon } from "lucide-react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";

import { Aviso, BotaoLink } from "@/components/blocos";
import { Atualizar } from "@/components/cliente";
import { PixMercadoPago, PixParaPagar } from "@/components/pix-mp";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    <main className="flex min-h-dvh flex-col items-center gap-4 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:justify-center">
      {aberta && c.provedor !== "pix_manual" && <Atualizar segundos={6} />}
      <Card className="w-full max-w-100">
        <CardHeader className="border-b">
          <CardTitle render={<h1 />} className="wrap-anywhere">
            {c.titulo}
          </CardTitle>
          {c.descricao && <CardDescription className="whitespace-pre-line wrap-anywhere">{c.descricao}</CardDescription>}
          <p className="mt-2 text-[2rem] leading-10 font-medium tabular-nums max-[359px]:text-[1.625rem]">{brl(c.valor)}</p>
          <div className="text-muted-foreground wrap-anywhere">
            {c.nomeCliente && <p>Para {c.nomeCliente}</p>}
            {aberta && <p>Vale até {dia(c.expiraEm)}</p>}
          </div>
        </CardHeader>
        <CardContent>
          {paga ? (
            <Alert variant="success" role="status">
              <CircleCheckIcon />
              <AlertTitle>Pagamento confirmado</AlertTitle>
              <AlertDescription>{c.pagaEm ? `Recebido em ${dia(c.pagaEm)}. ` : ""}Pode fechar esta página.</AlertDescription>
            </Alert>
          ) : !aberta ? (
            <Alert role="status">
              <AlertTitle>{vencida ? `Este link venceu em ${dia(c.expiraEm)}` : "Este link foi cancelado"}</AlertTitle>
              <AlertDescription>Peça um novo para quem enviou.</AlertDescription>
            </Alert>
          ) : c.provedor === "mercadopago" ? (
            <PixMercadoPago token={c.token} email={c.email} cartao={c.urlPagamento} />
          ) : c.provedor === "pix_manual" && c.pixCopiaCola ? (
            <PixParaPagar codigo={c.pixCopiaCola} qr={qrManual} depois="Depois de pagar, mande o comprovante para quem enviou este link." />
          ) : c.urlPagamento ? (
            <BotaoLink href={c.urlPagamento} size="lg" className="w-full">
              Ir para o pagamento
            </BotaoLink>
          ) : (
            <Aviso tipo="erro">Este link está sem forma de pagamento. Avise quem enviou.</Aviso>
          )}
        </CardContent>
      </Card>
      <p className="max-w-100 text-center text-muted-foreground wrap-anywhere">Cobrança enviada por {nomeSistema}</p>
    </main>
  );
}
