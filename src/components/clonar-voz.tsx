"use client";

import { Mic, Square, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { clonarMinhaVoz } from "@/acoes/conversas";
import { Expansivel } from "@/components/gaveta";
import { mmss, Ondas, useGravador } from "@/components/gravador";
import { Campo } from "@/components/ui";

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
        <div>
          <p className="text-[14px] text-tinta-2">Leia em voz alta, num lugar quieto. Um a dois minutos bastam: leia mais de uma vez se precisar.</p>
          <blockquote className="mt-3 whitespace-pre-line rounded-[10px] bg-rebaixo px-4 py-3 text-[15px] leading-relaxed">{ROTEIRO}</blockquote>
        </div>

        <div>
          {g.gravando ? (
            <div className="flex items-center gap-3 rounded-[10px] border border-linha px-3 py-2">
              <span className="ponto bg-erro" aria-hidden />
              <span className="num w-10 text-[14px]">{mmss(g.segundos)}</span>
              <div className="min-w-0 flex-1 overflow-hidden">
                <Ondas nivel={g.nivel} barras={28} />
              </div>
              <button
                type="button"
                className="btn btn-acao btn-sm"
                onClick={async () => {
                  const s = g.segundos;
                  const b = await g.parar();
                  if (b) adicionar(new File([b], `amostra.${b.type.includes("ogg") ? "ogg" : b.type.includes("mp4") ? "m4a" : "webm"}`, { type: b.type }), s);
                }}
              >
                <Square className="h-3.5 w-3.5" aria-hidden /> Parar
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-linha" onClick={() => void g.iniciar()} disabled={enviando || cheio}>
                <Mic className="h-4 w-4" strokeWidth={1.8} aria-hidden /> {amostras.length ? "Gravar mais uma" : "Gravar"}
              </button>
              <button type="button" className="btn btn-fantasma" onClick={() => entrada.current?.click()} disabled={enviando || cheio}>
                <Upload className="h-4 w-4" strokeWidth={1.8} aria-hidden /> Enviar áudios
              </button>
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
          {g.erro && (
            <p role="alert" className="mt-2 text-[14px] text-erro">
              {g.erro}
            </p>
          )}
          {cheio && <p className="mt-2 text-[13px] text-tinta-3">{MAXIMO} áudios é o máximo. Tire um para colocar outro.</p>}
        </div>

        {amostras.length > 0 && (
          <div>
            <ul className="caixa lista">
              {amostras.map((a, i) => (
                <li key={a.id} className="flex items-center gap-2 py-2 pl-3 pr-1.5">
                  <audio src={a.url} controls aria-label={`Áudio ${i + 1}`} className="h-9 min-w-0 flex-1" />
                  <button type="button" aria-label={`Tirar o áudio ${i + 1}`} title="Tirar" className="btn btn-fantasma btn-icone" onClick={() => setAmostras((x) => x.filter((y) => y.id !== a.id))}>
                    <Trash2 className="h-4 w-4" strokeWidth={1.8} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            {total > 0 && total < 45 && <p className="mt-2 text-[13px] text-alerta">Com menos de um minuto a voz sai menos parecida. Grave mais uma se puder.</p>}
          </div>
        )}

        {amostras.length > 0 && (
          <>
            <Campo rotulo="Nome da voz">
              <input value={nome} onChange={(e) => setNome(e.target.value)} className="campo sm:max-w-[320px]" maxLength={60} autoComplete="off" />
            </Campo>
            <button type="button" className="btn btn-acao self-start" disabled={enviando || g.gravando || !nome.trim()} onClick={clonar}>
              {enviando ? "Criando, leva até 1 minuto…" : "Criar a voz"}
            </button>
          </>
        )}
        <p role="status" className={`text-[14px] empty:hidden [overflow-wrap:anywhere] ${r?.ok ? "text-ok" : "text-erro"}`}>
          {r?.mensagem}
        </p>
      </div>
    </Expansivel>
  );
}
