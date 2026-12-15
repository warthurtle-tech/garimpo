/** Dias da semana começando na segunda. `n`: 0 = domingo … 6 = sábado. */
export const SEMANA = [
  { n: 1, curto: "seg", nome: "segunda" },
  { n: 2, curto: "ter", nome: "terça" },
  { n: 3, curto: "qua", nome: "quarta" },
  { n: 4, curto: "qui", nome: "quinta" },
  { n: 5, curto: "sex", nome: "sexta" },
  { n: 6, curto: "sáb", nome: "sábado" },
  { n: 0, curto: "dom", nome: "domingo" },
] as const;

/** "todos os dias", "de segunda a sábado" ou "seg, qua e sex". Aceita domingo como 0 ou 7. */
export function diasPorExtenso(dias: number[]) {
  const marcados = SEMANA.map((d) => dias.some((x) => x % 7 === d.n));
  const quantos = marcados.filter(Boolean).length;
  if (quantos === 7) return "todos os dias";
  const primeiro = marcados.indexOf(true);
  const ultimo = marcados.lastIndexOf(true);
  if (quantos > 2 && ultimo - primeiro + 1 === quantos) return `de ${SEMANA[primeiro].nome} a ${SEMANA[ultimo].nome}`;
  const nomes = SEMANA.filter((_, i) => marcados[i]).map((d) => (quantos < 3 ? d.nome : d.curto));
  return nomes.length < 2 ? (nomes[0] ?? "nenhum dia") : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}
