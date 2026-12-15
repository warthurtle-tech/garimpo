"use client";

import { gerarPixMp } from "@/acoes/pagar";
import { Copiar, Enviar, useFormulario } from "@/components/cliente";
import { Campo } from "@/components/ui";

/** O código vem antes no celular (o QR não serve para quem já está nele); no computador, o QR vem antes. */
export function PixParaPagar({ codigo, qr, depois }: { codigo: string; qr: string | null; depois: string }) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Copiar texto={codigo} rotulo="Copiar código Pix" className="btn btn-acao btn-lg w-full" />
        <p className="mt-2 text-[14px] text-tinta-2">No app do seu banco, escolha Pix Copia e Cola e cole o código.</p>
        <code className="num mt-3 block select-all rounded-lg bg-rebaixo px-3 py-2.5 text-[12px] leading-5 text-tinta-2 [overflow-wrap:anywhere]">{codigo}</code>
      </div>
      {qr && (
        <div className="flex flex-col items-center gap-2 pointer-fine:order-first">
          <p className="text-[14px] text-tinta-2">
            <span className="pointer-fine:hidden">Ou aponte a câmera de outro celular</span>
            <span className="hidden pointer-fine:inline">Aponte a câmera do app do banco</span>
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code do Pix" width={220} height={220} className="rounded-lg border border-linha bg-white p-2" />
        </div>
      )}
      <p className="text-[13px] text-tinta-3">{depois}</p>
    </div>
  );
}

export function PixMercadoPago({ token, email, cartao }: { token: string; email: string | null; cartao: string | null }) {
  const { ref, estado, despachar } = useFormulario(gerarPixMp.bind(null, token));
  const codigo = estado?.dados?.copiaCola as string | undefined;
  const imagem = estado?.dados?.imagem as string | undefined;
  return (
    <>
      {codigo ? (
        <PixParaPagar codigo={codigo} qr={imagem ? `data:image/png;base64,${imagem}` : null} depois="Esta página confirma sozinha quando o pagamento cair." />
      ) : (
        <form ref={ref} action={despachar} className="flex flex-col gap-3">
          <Campo rotulo="Seu e-mail" dica="O Mercado Pago pede para gerar o Pix.">
            <input name="email" type="email" defaultValue={email ?? ""} className="campo" autoComplete="email" autoCapitalize="none" spellCheck={false} required />
          </Campo>
          <Enviar className="btn btn-acao btn-lg w-full" pendente="Gerando o Pix…">
            Pagar com Pix
          </Enviar>
          {estado && !estado.ok && (
            <p role="alert" className="text-[14px] text-erro">
              {estado.mensagem}
            </p>
          )}
        </form>
      )}
      {cartao && (
        <a href={cartao} className="btn btn-linha btn-lg mt-3 w-full">
          Pagar com cartão
        </a>
      )}
    </>
  );
}
