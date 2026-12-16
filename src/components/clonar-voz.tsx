"use client";

import { MicIcon, SquareIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { clonarMinhaVoz } from "@/acoes/conversas";
import { Campo, Lista, Ponto } from "@/components/blocos";
import { BotaoIcone } from "@/components/botao-icone";
import { DoisTextos, Esperando } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { mmss, Ondas, useGravador } from "@/components/gravador";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item } from "@/components/ui/item";

const ROTEIRO = `Oi, tudo bem? Aqui é quem cuida dos sites. Eu vi o seu negócio no Google e achei o trabalho de vocês muito bonito, então montei uma prévia de como ficaria uma página só sua, com os horários, as fotos e o botão do WhatsApp.

Se fizer sentido, eu te mando o link agora. Leva um minutinho para olhar. Qualquer dúvida, pode me chamar por aqui mesmo, tá? Obrigado e até já!`;

const MAXIMO = 5;

type Amostra = { id: number; arquivo: File; url: string; segundos: number | null };

/**
 * Clonar a própria voz (ElevenLabs, Instant Voice Cloning). Grave lendo o
 * roteiro (1 a 2 minutos, lugar quieto) ou envie áudios seus. A voz nova
 * vira a voz da conexão ElevenLabs e já fica ligada.
 */
export function ClonarVoz() {
  const g = useGravador();
  const [amostras, setAmostras] = useState<Amostra[]>([]);
  const [nome, setNome] = useState("Minha voz");
  const [r, setR] = useState<{ ok: boolean; mensagem?: string } | null>(null);
  const [enviando, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);
  const proximoId = useRef(0);
  const router = useRouter();

  // As gravações vivem na memória do navegador: solta todas ao sair da tela.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const abertas = urls.current;
    return () => abertas.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const adicionar = (arquivo: File, segundos: number | null) => {
    const url = URL.createObjectURL(arquivo);
    urls.current.add(url);
    const nova = { id: proximoId.current++, arquivo, url, segundos };
    setAmostras((a) => [...a, nova].slice(-MAXIMO));
    setR(null);
  };
  const total = amostras.reduce((n, a) => n + (a.segundos ?? 0), 0);
  const cheio = amostras.length >= MAXIMO;

  const clonar = () =>
    iniciar(async () => {
      const f = new FormData();
      f.append("nome", nome);
      for (const a of amostras) f.append("amostras", a.arquivo);
      const x = await clonarMinhaVoz(null, f).catch(() => ({ ok: false, mensagem: "Sem resposta do servidor. Suas gravações continuam aqui: tente de novo." }));
      setR(x);
      if (x?.ok) {
        setAmostras([]);
        router.refresh();
      }
    });

  return (
    <Expansivel titulo="Usar a minha voz" resumo="Grave um texto curto e a ElevenLabs cria uma voz igual à sua. Só em plano pago de lá." acao="Abrir">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3">
          <p className="text-foreground/80">Leia em voz alta, num lugar quieto. Um a dois minutos bastam: leia mais de uma vez se precisar.</p>
          <blockquote className="rounded-md bg-muted px-4 py-3 leading-relaxed whitespace-pre-line">{ROTEIRO}</blockquote>
        </div>

        <div className="flex flex-col gap-2">
          {g.gravando ? (
            <Item variant="outline" size="sm" className="flex-nowrap">
              <Ponto tom="erro" />
              <span className="w-10 tabular-nums">{mmss(g.segundos)}</span>
              <span className="flex min-w-0 flex-1 overflow-hidden">
                <Ondas nivel={g.nivel} barras={28} />
              </span>
              <Button
                size="sm"
                onClick={async () => {
                  const s = g.segundos;
                  const b = await g.parar();
                  if (b) adicionar(new File([b], `amostra.${b.type.includes("ogg") ? "ogg" : b.type.includes("mp4") ? "m4a" : "webm"}`, { type: b.type }), s);
                }}
              >
                <SquareIcon data-icon="inline-start" /> Parar
              </Button>
            </Item>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void g.iniciar()} disabled={enviando || cheio}>
                <MicIcon data-icon="inline-start" /> {amostras.length ? "Gravar mais uma" : "Gravar"}
              </Button>
              <Button variant="ghost" onClick={() => entrada.current?.click()} disabled={enviando || cheio}>
                <UploadIcon data-icon="inline-start" /> Enviar áudios
              </Button>
            </div>
          )}
          <input
            ref={entrada}
            type="file"
            accept="audio/*"
            multiple
            hidden
            onChange={(e) => {
              for (const f of Array.from(e.target.files ?? [])) adicionar(f, null);
              e.target.value = "";
            }}
          />
          {g.erro && <FieldError>{g.erro}</FieldError>}
          {cheio && <FieldDescription>{MAXIMO} áudios é o máximo. Tire um para colocar outro.</FieldDescription>}
        </div>

        {amostras.length > 0 && (
          <>
            <div className="flex flex-col gap-2">
              <Lista>
                {amostras.map((a, i) => (
                  <Item key={a.id} variant="row" role="listitem" size="sm" className="pr-1.5 sm:pr-1.5 sm:pl-3">
                    <audio src={a.url} controls aria-label={`Áudio ${i + 1}`} className="h-9 min-w-0 flex-1" />
                    <BotaoIcone nome={`Tirar o áudio ${i + 1}`} onClick={() => setAmostras((x) => x.filter((y) => y.id !== a.id))}>
                      <Trash2Icon />
                    </BotaoIcone>
                  </Item>
                ))}
              </Lista>
              {total > 0 && total < 45 && <p className="text-warning">Com menos de um minuto a voz sai menos parecida. Grave mais uma se puder.</p>}
            </div>
            <Campo rotulo="Nome da voz" className="sm:max-w-80">
              <Input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} autoComplete="off" />
            </Campo>
            <Button className="self-start" disabled={enviando || g.gravando || !nome.trim()} onClick={clonar}>
              <DoisTextos um="Criar a voz" outro={<Esperando texto="Criando, leva até 1 minuto…" />} trocado={enviando} />
            </Button>
          </>
        )}
        {r?.mensagem && (
          <FieldError role={r.ok ? "status" : "alert"} className={r.ok ? "text-success" : undefined}>
            {r.mensagem}
          </FieldError>
        )}
      </div>
    </Expansivel>
  );
}
