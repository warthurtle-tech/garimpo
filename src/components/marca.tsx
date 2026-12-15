/** O símbolo do Garimpo, parado. */
export function Marca({ tamanho = 22 }: { tamanho?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/simbolo.svg" width={tamanho} height={tamanho} alt="" aria-hidden className="shrink-0" />;
}
