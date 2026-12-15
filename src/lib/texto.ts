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

/** Texto de um campo do formulário. O navegador manda a quebra de linha como \r\n, e na mensagem ela sairia dobrada. */
export const doCampo = (f: FormData, campo: string) => String(f.get(campo) ?? "").replace(/\r\n?/g, "\n").trim();
