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

/** O símbolo da marca na cor dela. Vai sempre ao lado do nome: quem usa leitor de tela não ouve duas vezes. */
export function LogoMarca({ id }: { id: string }) {
  const ic = ICONES[id];
  if (!ic) {
    const s = SIGLAS[id] ?? { sigla: id.slice(0, 2), cor: "#475467" };
    return (
      <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md text-[11px] font-medium text-white" style={{ background: s.cor }}>
        {s.sigla}
      </span>
    );
  }
  // Marca preta: no tema escuro ela sumiria, então acompanha a cor do texto.
  const cor = ["000000", "191919", "181717"].includes(ic.hex) ? "var(--foreground)" : `#${ic.hex}`;
  return (
    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md border bg-card">
      <svg viewBox="0 0 24 24" className="size-4" fill={cor}>
        <path d={ic.path} />
      </svg>
    </span>
  );
}
