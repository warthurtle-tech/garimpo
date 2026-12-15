/**
 * Lê um valor em reais do jeito que as pessoas digitam e devolve em centavos:
 * "1.497,50", "R$ 497", "1.497" (milhar) e também "497.50", o ponto que muito
 * teclado de celular põe no lugar da vírgula. Sem número, devolve null.
 */
export function lerCentavos(texto: string): number | null {
  const t = texto.replace(/[R$\s]/g, "");
  if (!/^[\d.,]*\d[\d.,]*$/.test(t)) return null;
  // O último sinal seguido de um ou dois algarismos separa os centavos; os outros separam milhar.
  const m = t.match(/^(.*)[.,](\d{1,2})$/);
  const reais = Number((m ? m[1] : t).replace(/[.,]/g, "") || 0);
  const centavos = m ? Number(m[2].padEnd(2, "0")) : 0;
  return reais * 100 + centavos;
}
