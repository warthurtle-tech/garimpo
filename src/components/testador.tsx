"use client";

import { useMemo, useState, type ReactNode } from "react";

import { Campo } from "@/components/ui";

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
      <mark key={k} className="rounded-[4px] bg-erro-suave px-0.5 text-erro">
        {texto.slice(m.ini, m.fim)}
      </mark>,
    );
    cursor = m.fim;
  });
  pedacos.push(texto.slice(cursor));

  return (
    <div className="flex flex-col gap-5">
      <Campo rotulo="Mensagem" dica="Só testa: nada é enviado.">
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} className="campo" placeholder="Escreva ou cole aqui" />
      </Campo>
      {texto.trim() && (
        <section aria-live="polite">
          <p className={`selo ${achados.length ? "selo-erro" : "selo-ok"}`}>{achados.length ? (achados.length === 1 ? "1 termo proibido" : `${achados.length} termos proibidos`) : "Pode sair"}</p>
          {achados.length > 0 && (
            <>
              <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed [overflow-wrap:anywhere]">{pedacos}</p>
              <ul className="caixa lista mt-4">
                {achados.map((a, k) => (
                  <li key={k} className="px-4 py-2.5 [overflow-wrap:anywhere]">
                    <p className="text-[14px]">{texto.slice(a.ini, a.fim)}</p>
                    {(a.item.substituicao !== null || a.item.motivo) && (
                      <p className="text-[13px] text-tinta-3">{[a.item.substituicao !== null && (a.item.substituicao ? `Troque por "${a.item.substituicao}".` : "Tire do texto."), a.item.motivo].filter(Boolean).join(" ")}</p>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}
