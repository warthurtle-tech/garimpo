/**
 * Pix "copia e cola" estático (BR Code / EMV) com valor, a partir da chave.
 * Funciona em qualquer banco; a confirmação do pagamento é feita à mão.
 */

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, "0")}${valor}`;

const semAcento = (s: string, max: number) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 .\-@]/g, "")
    .trim()
    .slice(0, max) || "X";

function crc16(s: string) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function cpfValido(d: string) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const digito = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    return ((s * 10) % 11) % 10;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

/**
 * A chave do jeito que o banco guarda: CPF e CNPJ sem pontuação, celular com +55, e-mail em
 * minúsculas. null = não parece chave Pix.
 */
export function chavePix(digitada: string): string | null {
  const t = digitada.trim();
  if (t.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? t.toLowerCase() : null;
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(t)) return t.toLowerCase();
  // O CNPJ novo pode ter letras
  const cnpj = t.replace(/[.\/\s-]/g, "").toUpperCase();
  if (/^[A-Z0-9]{12}\d{2}$/.test(cnpj)) return cnpj;
  if (!/^[+\d().\s-]+$/.test(t)) return null;
  const d = t.replace(/\D/g, "");
  if (t.startsWith("+")) return d.length >= 10 ? `+${d}` : null;
  if (/^55\d{10,11}$/.test(d)) return `+${d}`;
  // Onze dígitos: CPF ou celular com DDD. Com parênteses é celular; senão, vale o dígito do CPF.
  if (d.length === 11) return !t.includes("(") && cpfValido(d) ? d : /^[1-9]\d9/.test(d) ? `+55${d}` : null;
  return /^[1-9]\d[2-5]\d{7}$/.test(d) ? `+55${d}` : null;
}

export function pixCopiaCola(o: { chave: string; nome: string; cidade: string; valorCentavos: number; txid?: string }) {
  const conta = campo("00", "br.gov.bcb.pix") + campo("01", chavePix(o.chave) ?? o.chave.trim());
  const txid = (o.txid ?? "***").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const corpo =
    campo("00", "01") +
    campo("26", conta) +
    campo("52", "0000") +
    campo("53", "986") +
    campo("54", (o.valorCentavos / 100).toFixed(2)) +
    campo("58", "BR") +
    campo("59", semAcento(o.nome, 25)) +
    campo("60", semAcento(o.cidade, 15)) +
    campo("62", campo("05", txid)) +
    "6304";
  return corpo + crc16(corpo);
}
