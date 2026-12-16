"use client";

import { gerarPixMp } from "@/acoes/pagar";
import { BotaoLink, Campo } from "@/components/blocos";
import { Copiar, Enviar, useFormulario } from "@/components/cliente";
import { Codigo } from "@/components/codigo";
import { FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** O código vem antes no celular (o QR não serve para quem já está nele); no computador, o QR vem antes. */
export function PixParaPagar({ codigo, qr, depois }: { codigo: string; qr: string | null; depois: string }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <Copiar texto={codigo} rotulo="Copiar código Pix" variant="default" size="lg" className="w-full" />
        <p className="text-foreground/80">No app do seu banco, escolha Pix Copia e Cola e cole o código.</p>
        <Codigo quebra className="select-all">
          {codigo}
        </Codigo>
      </div>
      {qr && (
        <div className="flex flex-col items-center gap-2 pointer-fine:order-first">
          <p className="text-foreground/80">
            <span className="pointer-fine:hidden">Ou aponte a câmera de outro celular</span>
            <span className="hidden pointer-fine:inline">Aponte a câmera do app do banco</span>
          </p>
          {/* Fundo branco também no tema escuro: sem ele, o aplicativo do banco não lê. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code do Pix" width={220} height={220} className="rounded-lg border bg-white p-2" />
        </div>
      )}
      <p className="text-muted-foreground">{depois}</p>
    </div>
  );
}

export function PixMercadoPago({ token, email, cartao }: { token: string; email: string | null; cartao: string | null }) {
  const { ref, estado, despachar } = useFormulario(gerarPixMp.bind(null, token));
  const codigo = estado?.dados?.copiaCola as string | undefined;
  const imagem = estado?.dados?.imagem as string | undefined;
  return (
    <div className="flex flex-col gap-3">
      {codigo ? (
        <PixParaPagar codigo={codigo} qr={imagem ? `data:image/png;base64,${imagem}` : null} depois="Esta página confirma sozinha quando o pagamento cair." />
      ) : (
        <form ref={ref} action={despachar}>
          <FieldGroup>
            <Campo rotulo="Seu e-mail" dica="O Mercado Pago pede para gerar o Pix.">
              <Input name="email" type="email" defaultValue={email ?? ""} autoComplete="email" autoCapitalize="none" spellCheck={false} required />
            </Campo>
            <Enviar size="lg" className="w-full" pendente="Gerando o Pix…">
              Pagar com Pix
            </Enviar>
            {estado && !estado.ok && <FieldError>{estado.mensagem}</FieldError>}
          </FieldGroup>
        </form>
      )}
      {cartao && (
        <BotaoLink href={cartao} variant="outline" size="lg" className="w-full">
          Pagar com cartão
        </BotaoLink>
      )}
    </div>
  );
}
