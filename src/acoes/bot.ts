"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { configBot, salvarConfigBot, salvarPrompt } from "@/lib/bot/config";
import { pausarBot, retomarBot } from "@/lib/bot/fila";
import { exigirUsuario } from "@/lib/sessao";
import { normalizarNumero } from "@/lib/telefone";

const t = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string, min: number, max: number, padrao: number) => Math.min(max, Math.max(min, Number(t(f, k)) || padrao));

export async function ligarBot(ligar: boolean) {
  await exigirUsuario();
  await salvarConfigBot({ ligado: ligar });
  revalidatePath("/bot");
}

export async function ligarFollowup(ligar: boolean) {
  await exigirUsuario();
  const c = await configBot();
  await salvarConfigBot({ followup: { ...c.followup, ligado: ligar } });
  revalidatePath("/bot");
}

export async function ligarProspeccao(ligar: boolean) {
  await exigirUsuario();
  await salvarConfigBot({ prospeccao: { ligada: ligar } });
  revalidatePath("/bot");
}

export async function salvarBot(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const c = await configBot();
  const alerta = normalizarNumero(t(f, "numeroAlerta"));
  if (t(f, "numeroAlerta") && !alerta) return { ok: false, mensagem: "Número de aviso inválido: use DDD e número (ex.: 54 99999-9999)." };
  const ignorar = t(f, "ignorarNumeros")
    .split(/[\s,;]+/)
    .map((x) => normalizarNumero(x))
    .filter(Boolean) as string[];
  const dias = f.getAll("dias").map(Number).filter((d) => d >= 1 && d <= 7);
  await salvarConfigBot({
    nomeAssistente: t(f, "nomeAssistente").slice(0, 60),
    nomeEmpresa: t(f, "nomeEmpresa").slice(0, 80),
    nomeDono: t(f, "nomeDono").slice(0, 60),
    horarioDono: t(f, "horarioDono").slice(0, 120),
    numeroAlerta: alerta ?? "",
    esperaSeg: num(f, "esperaSeg", 5, 120, 15),
    pausaHoras: num(f, "pausaHoras", 1, 72, 2),
    maxRespostasHora: num(f, "maxRespostasHora", 5, 100, 20),
    ignorarNumeros: [...new Set(ignorar)],
    followup: { ...c.followup, dias: dias.length ? dias : c.followup.dias, horaInicio: num(f, "horaInicio", 0, 23, 9), horaFim: num(f, "horaFim", 1, 24, 19) },
  });
  revalidatePath("/bot");
  return { ok: true, mensagem: "Bot salvo." };
}

export async function salvarRoteiro(roteiro: "sites" | "encarte", _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const texto = String(f.get("texto") ?? "");
  if (roteiro === "sites" && texto.trim().length < 200) return { ok: false, mensagem: "O roteiro de sites parece vazio. Cole o prompt inteiro." };
  await salvarPrompt(roteiro, texto);
  revalidatePath("/bot");
  return { ok: true, mensagem: `Roteiro de ${roteiro} salvo (${texto.length.toLocaleString("pt-BR")} caracteres).` };
}

export async function botNaConversa(negocioId: string, ligar: boolean) {
  await exigirUsuario();
  if (ligar) await retomarBot(negocioId, "Reativado pelo painel.");
  else await pausarBot(negocioId, 24 * 365, "Pausado pelo painel", "dono");
  revalidatePath(`/negocios/${negocioId}`);
  revalidatePath("/bot");
}
