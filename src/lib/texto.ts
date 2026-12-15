/** Para comparar texto como as pessoas digitam: sem acento e sem diferença de maiúscula. */
export const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Endereço de site para ler: sem https, www, barra no fim nem código de propaganda (?utm…). */
export const enderecoCurto = (url: string) =>
  url
    .replace(/^https?:\/\/(www\.)?/i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/$/, "");
