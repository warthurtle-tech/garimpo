"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { configBot, salvarConfigBot, salvarPrompt, type ConfigBot } from "@/lib/bot/config";
import { pausarBot, retomarBot } from "@/lib/bot/fila";
import { exigirUsuario } from "@/lib/sessao";
import { lerNumeros, normalizarNumero } from "@/lib/telefone";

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

/** A tela tem um formulário por assunto: campo que não veio fica como está. */
export async function salvarBot(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const c = await configBot();
  const novo: Partial<ConfigBot> = {};

  for (const [k, max] of [["nomeAssistente", 60], ["nomeEmpresa", 80], ["nomeDono", 60], ["horarioDono", 120]] as const) if (f.has(k)) novo[k] = t(f, k).slice(0, max);
  for (const [k, min, max] of [["esperaSeg", 5, 120], ["pausaHoras", 1, 72], ["maxRespostasHora", 5, 100]] as const) if (f.has(k)) novo[k] = num(f, k, min, max, c[k]);
  if (f.has("numeroAlerta")) {
    const alerta = normalizarNumero(t(f, "numeroAlerta"));
    if (t(f, "numeroAlerta") && !alerta) return { ok: false, mensagem: "Número de aviso inválido: use DDD e número (ex.: 54 99999-9999)." };
    novo.numeroAlerta = alerta ?? "";
  }
  if (f.has("ignorarNumeros")) {
    const { numeros, ruim } = lerNumeros(t(f, "ignorarNumeros"));
    if (ruim) return { ok: false, mensagem: `Não entendi o número "${ruim}". Use DDD e número, um por linha.` };
    novo.ignorarNumeros = numeros;
  }
  if (f.has("horaInicio")) {
    const dias = f.getAll("dias").map(Number).filter((d) => d >= 1 && d <= 7);
    if (!dias.length) return { ok: false, mensagem: "Escolha pelo menos um dia." };
    const [horaInicio, horaFim] = [num(f, "horaInicio", 0, 23, 9), num(f, "horaFim", 1, 24, 19)];
    if (horaFim <= horaInicio) return { ok: false, mensagem: "O fim precisa ser depois do começo." };
    novo.followup = { ...c.followup, dias, horaInicio, horaFim };
  }
  await salvarConfigBot(novo);
  revalidatePath("/bot");
  return { ok: true, mensagem: "Salvo." };
}

export async function salvarRoteiro(roteiro: "sites" | "encarte", _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const texto = String(f.get("texto") ?? "");
  if (roteiro === "sites" && texto.trim().length < 200) return { ok: false, mensagem: "O roteiro de sites parece vazio. Cole o prompt inteiro." };
  await salvarPrompt(roteiro, texto);
  revalidatePath("/bot");
  return { ok: true, mensagem: "Roteiro salvo. Já vale na próxima resposta." };
}

export async function botNaConversa(negocioId: string, ligar: boolean) {
  await exigirUsuario();
  if (ligar) await retomarBot(negocioId, "Reativado pelo painel.");
  else await pausarBot(negocioId, 24 * 365, "Pausado pelo painel", "dono");
  revalidatePath(`/negocios/${negocioId}`);
  revalidatePath("/bot");
}
