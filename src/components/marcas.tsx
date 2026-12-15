import { siCloudflarepages, siInstagram, siOpenstreetmap, siX, siDocker, siGithub, siGooglemaps, siMercadopago, siMeta, siPix, siPostgresql, siResend, siStripe, siSupabase, siVercel, siWhatsapp, siClaude, siN8n, siAnthropic, siGooglegemini, siDeepseek, siOpenrouter, siElevenlabs, siDeepgram, type SimpleIcon } from "simple-icons";

/** Ícones das marcas (Simple Icons, CC0). Sem ícone oficial: sigla num quadrado. */
const ICONES: Record<string, SimpleIcon> = {
  mercadopago: siMercadopago,
  stripe: siStripe,
  pix_manual: siPix,
  pix: siPix,
  baileys: siWhatsapp,
  whatsapp: siWhatsapp,
  meta: siMeta,
  rastro: siGooglemaps,
  maps: siGooglemaps,
  resend: siResend,
  supabase: siSupabase,
  vercel: siVercel,
  github: siGithub,
  docker: siDocker,
  postgres: siPostgresql,
  claude: siClaude,
  n8n: siN8n,
  x: siX,
  anthropic: siAnthropic,
  google: siGooglegemini,
  xai: siX,
  deepseek: siDeepseek,
  openrouter: siOpenrouter,
  elevenlabs: siElevenlabs,
  deepgram: siDeepgram,
  cloudflare_pages: siCloudflarepages,
  osm: siOpenstreetmap,
  meta_instagram: siInstagram,
};

const SIGLAS: Record<string, { sigla: string; cor: string }> = {
  mamaevireidev: { sigla: "mvd", cor: "#1677d4" },
  deidegraca: { sigla: "dg", cor: "#e4572e" },
  asaas: { sigla: "as", cor: "#0030b9" },
  evolution: { sigla: "Ev", cor: "#0e7490" },
  zapi: { sigla: "Z", cor: "#1f2937" },
  openai: { sigla: "AI", cor: "#10a37f" },
  groq: { sigla: "gq", cor: "#f55036" },
  compativel: { sigla: "</>", cor: "#475467" },
  local: { sigla: "BR", cor: "#15803d" },
};

/** O símbolo da marca na cor dela. Vai sempre ao lado do nome: sem `titulo`, quem usa leitor de tela não ouve duas vezes. */
export function LogoMarca({ id, tamanho = 40, titulo }: { id: string; tamanho?: number; titulo?: string }) {
  const ic = ICONES[id];
  const caixa = { width: tamanho, height: tamanho, borderRadius: Math.round(tamanho * 0.25) };
  const nome = titulo ? { role: "img", "aria-label": titulo, title: titulo } : { "aria-hidden": true };
  if (!ic) {
    const s = SIGLAS[id] ?? { sigla: id.slice(0, 2), cor: "#475467" };
    return (
      <span {...nome} className="grid shrink-0 place-items-center font-medium text-white" style={{ ...caixa, background: s.cor, fontSize: tamanho * 0.38 }}>
        {s.sigla}
      </span>
    );
  }
  const cor = ["000000", "191919", "181717"].includes(ic.hex) ? "var(--tinta)" : `#${ic.hex}`;
  return (
    <span {...nome} className="grid shrink-0 place-items-center border border-linha bg-superficie" style={caixa}>
      <svg viewBox="0 0 24 24" width={tamanho * 0.56} height={tamanho * 0.56} fill={cor} aria-hidden>
        <path d={ic.path} />
      </svg>
    </span>
  );
}
