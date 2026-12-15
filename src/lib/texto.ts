/** Para comparar texto como as pessoas digitam: sem acento e sem diferença de maiúscula. */
export const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
