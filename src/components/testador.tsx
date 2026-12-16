"use client";

import { useMemo, useState, type ReactNode } from "react";

import { Campo, Linha, Lista } from "@/components/blocos";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";

type Item = { id: string; termo: string; tipo: string; substituicao: string | null; motivo: string | null };

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Cola um texto e vê, na hora, o que a lista negra pega (mesma regra do servidor). */
export function Testador({ itens }: { itens: Item[] }) {
  const [texto, setTexto] = useState("");
  const achados = useMemo(() => {
    const marcas: { ini: number; fim: number; item: Item }[] = [];
    const alvo = semAcento(texto);
    for (const i of itens) {
      if (i.tipo === "REGRA") continue;
      let re: RegExp;
      try {
        re = i.tipo === "REGEX" ? new RegExp(i.termo, "giu") : new RegExp(`(?<![\\p{L}\\p{N}])${escapar(semAcento(i.termo))}(?![\\p{L}\\p{N}])`, "giu");
      } catch {
        continue;
      }
      for (const m of (i.tipo === "REGEX" ? texto : alvo).matchAll(re)) {
        if (m.index === undefined || !m[0]) continue;
        marcas.push({ ini: m.index, fim: m.index + m[0].length, item: i });
      }
    }
    return marcas.sort((a, b) => a.ini - b.ini).filter((m, k, l) => k === 0 || m.ini >= l[k - 1].fim);
  }, [texto, itens]);

  const pedacos: ReactNode[] = [];
  let cursor = 0;
  achados.forEach((m, k) => {
    pedacos.push(texto.slice(cursor, m.ini));
    pedacos.push(
      <mark key={k} className="rounded-sm bg-destructive/10 px-0.5 text-destructive">
        {texto.slice(m.ini, m.fim)}
      </mark>,
    );
    cursor = m.fim;
  });
  pedacos.push(texto.slice(cursor));

  return (
    <div className="flex flex-col gap-5">
      <Campo rotulo="Mensagem" dica="Só testa: nada é enviado.">
        <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} className="min-h-32" placeholder="Escreva ou cole aqui" />
      </Campo>
      {texto.trim() && (
        <section aria-live="polite" className="flex flex-col items-start gap-4">
          <Badge variant={achados.length ? "destructive" : "success"}>{achados.length ? (achados.length === 1 ? "1 termo proibido" : `${achados.length} termos proibidos`) : "Pode sair"}</Badge>
          {achados.length > 0 && (
            <>
              <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere">{pedacos}</p>
              <Lista className="self-stretch">
                {achados.map((a, k) => (
                  <Linha
                    key={k}
                    className="min-h-11 py-2.5"
                    titulo={texto.slice(a.ini, a.fim)}
                    texto={[a.item.substituicao !== null && (a.item.substituicao ? `Troque por "${a.item.substituicao}".` : "Tire do texto."), a.item.motivo].filter(Boolean).join(" ")}
                  />
                ))}
              </Lista>
            </>
          )}
        </section>
      )}
    </div>
  );
}
