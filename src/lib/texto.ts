/** Para comparar texto como as pessoas digitam: sem acento e sem diferença de maiúscula. */
export const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Para endereço (slug): sem acento, minúsculo e com hífen no lugar do resto. */
export const slugificar = (t: string, max: number) =>
  semAcento(t)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, max);

/** JSON guardado em coluna de texto. Estragado, vale o padrão. */
export function lerJson<T>(texto: string, padrao: T): T {
  try {
    return JSON.parse(texto);
  } catch {
    return padrao;
  }
}

/** Endereço de site para ler: sem https, www, barra no fim nem código de propaganda (?utm…). */
export const enderecoCurto = (url: string) =>
  url
    .replace(/^https?:\/\/(www\.)?/i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/$/, "");

/** Texto de um campo do formulário. O navegador manda a quebra de linha como \r\n, e na mensagem ela sairia dobrada. */
export const doCampo = (f: FormData, campo: string) => String(f.get(campo) ?? "").replace(/\r\n?/g, "\n").trim();
