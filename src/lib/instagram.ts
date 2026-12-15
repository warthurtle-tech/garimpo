import "server-only";

import { integracao } from "@/lib/config";

/**
 * Perfil público de um lead pela API oficial do Instagram (Business Discovery):
 * com a SUA conta profissional ligada em Conexões → Instagram, dá para ler foto
 * do perfil, bio e últimas postagens de outra conta profissional. Conta pessoal
 * ou privada não aparece: nesse caso as fotos vão à mão no briefing.
 */

const GRAPH = "https://graph.facebook.com";

export class InstagramErro extends Error {}

export type PerfilInstagram = {
  usuario: string;
  nome: string | null;
  bio: string | null;
  fotoPerfil: string | null;
  posts: { url: string; legenda: string | null; link: string | null }[];
};

async function pedir<T>(caminho: string, token: string): Promise<T> {
  // O token vai no cabeçalho: em URL ele acabaria em log.
  const r = await fetch(`${GRAPH}/${caminho}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000), cache: "no-store" }).catch(() => null);
  if (!r) throw new InstagramErro("O Instagram não respondeu.");
  const d = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number; error_subcode?: number } };
  if (!r.ok || d.error) {
    const c = d.error?.code;
    if (c === 190) throw new InstagramErro("O token do Instagram venceu ou não vale. Gere outro e cole em Conexões → Instagram.");
    if (c === 4 || c === 17 || c === 32 || r.status === 429) throw new InstagramErro("Limite de consultas do Instagram atingido. Tente daqui a pouco.");
    if (c === 10 || c === 200) throw new InstagramErro("O token do Instagram não tem permissão (precisa de instagram_basic e instagram_manage_insights).");
    if (c === 110 || d.error?.error_subcode === 2207013) throw new InstagramErro("Perfil não encontrado, ou não é conta profissional.");
    throw new InstagramErro(`O Instagram recusou a consulta: ${(d.error?.message ?? `erro ${r.status}`).slice(0, 160)}`);
  }
  return d;
}

async function credenciais() {
  const v = await integracao("instagram", "meta_instagram");
  const conta = String(v?.contaId ?? "").trim();
  const token = String(v?.token ?? "").trim();
  return conta && token ? { conta, token } : null;
}

export const instagramLigado = async () => !!(await credenciais());

type Descoberta = {
  business_discovery?: {
    username?: string;
    name?: string;
    biography?: string;
    profile_picture_url?: string;
    media?: { data?: { media_type?: string; media_url?: string; thumbnail_url?: string; caption?: string; permalink?: string }[] };
  };
};

export async function perfilInstagram(usuario: string): Promise<PerfilInstagram> {
  const c = await credenciais();
  if (!c) throw new InstagramErro("Instagram não ligado em Conexões.");
  if (!/^[A-Za-z0-9._]{1,30}$/.test(usuario)) throw new InstagramErro("Usuário do Instagram inválido.");
  const campos = `business_discovery.username(${usuario}){username,name,biography,profile_picture_url,media.limit(12){media_type,media_url,thumbnail_url,caption,permalink}}`;
  const b = (await pedir<Descoberta>(`${encodeURIComponent(c.conta)}?fields=${encodeURIComponent(campos)}`, c.token)).business_discovery;
  if (!b) throw new InstagramErro("Perfil não encontrado, ou não é conta profissional.");
  return {
    usuario: b.username ?? usuario,
    nome: b.name ?? null,
    bio: b.biography ?? null,
    fotoPerfil: b.profile_picture_url ?? null,
    posts: (b.media?.data ?? [])
      .map((m) => ({ url: (m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url) ?? "", legenda: m.caption ?? null, link: m.permalink ?? null }))
      .filter((m) => m.url),
  };
}

export async function testarInstagram(): Promise<{ ok: boolean; mensagem: string }> {
  const c = await credenciais();
  if (!c) return { ok: false, mensagem: "Preencha o ID da conta e o token." };
  try {
    const d = await pedir<{ username?: string }>(`${encodeURIComponent(c.conta)}?fields=username`, c.token);
    return { ok: true, mensagem: `Conectado como @${d.username ?? "?"}.` };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}
