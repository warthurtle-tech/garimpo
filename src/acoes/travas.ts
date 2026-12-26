"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { apagarPrecos, lerPrecos, salvarPrecos, type Precos } from "@/lib/custos";
import { exigirUsuario } from "@/lib/sessao";
import { lerNumeros } from "@/lib/telefone";
import { salvarTrava, type IdTrava, type Travas } from "@/lib/travas";

const IDS: IdTrava[] = ["pausa", "modoTeste", "limiteDia", "espacamento", "horario", "iaPorConversa", "iaPorDia", "iaAtraso", "teto"];

export async function ligarTrava(id: IdTrava, ligado: boolean) {
  await exigirUsuario();
  if (!IDS.includes(id)) throw new Error("Trava desconhecida.");
  await salvarTrava(id, { ligado } as Partial<Travas[typeof id]>);
  revalidatePath("/", "layout");
}

/** Salva só os valores de uma trava (o interruptor fica como está). */
export async function ajustarTrava(id: IdTrava, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  if (!IDS.includes(id)) return { ok: false, mensagem: "Trava desconhecida." };
  const n = (k: string) => Number(String(f.get(k) ?? "").replace(",", "."));
  const dados: Record<string, unknown> = {};
  if (id === "modoTeste") {
    const { numeros, ruim } = lerNumeros(String(f.get("numeros") ?? ""));
    if (ruim) return { ok: false, mensagem: `Não entendi o número "${ruim}". Use DDD e número, um por linha.` };
    dados.numeros = numeros;
  }
  if (id === "limiteDia" || id === "iaPorConversa" || id === "iaPorDia") dados.valor = n("valor");
  if (id === "espacamento" || id === "iaAtraso") {
    // O intervalo entre primeiras mensagens vem da tela em minutos.
    const [min, max] = f.has("minMin") ? [n("minMin") * 60, n("maxMin") * 60] : [n("minSeg"), n("maxSeg")];
    if (max < min) return { ok: false, mensagem: "O máximo não pode ser menor que o mínimo." };
    Object.assign(dados, { minSeg: min, maxSeg: max });
  }
  if (id === "horario") {
    const [inicio, fim, dias] = [String(f.get("inicio")), String(f.get("fim")), f.getAll("dias").map(Number)];
    if (!dias.length) return { ok: false, mensagem: "Escolha pelo menos um dia." };
    if (inicio === fim) return { ok: false, mensagem: "O começo e o fim não podem ser iguais." };
    Object.assign(dados, { inicio, fim, dias });
  }
  if (id === "teto") dados.reaisDia = n("reaisDia");
  await salvarTrava(id, dados as Partial<Travas[typeof id]>);
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Salvo." };
}

export async function salvarPrecosAcao(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const atual = await lerPrecos();
  // Campo vazio não é zero: vale o preço que já estava
  const num = (v: FormDataEntryValue | null) => {
    const t = String(v ?? "").trim();
    const x = t ? Number(t.replace(",", ".")) : NaN;
    return Number.isFinite(x) && x >= 0 ? x : null;
  };
  const novo: Precos = { dolar: num(f.get("dolar")) || atual.dolar, ia: {}, transcricao: { ...atual.transcricao }, voz: { ...atual.voz } };
  const modelos = f.getAll("ia_modelo").map(String);
  const entradas = f.getAll("ia_entrada");
  const saidas = f.getAll("ia_saida");
  modelos.forEach((m, i) => {
    const e = num(entradas[i]) ?? atual.ia[m.trim()]?.entrada ?? null;
    const s = num(saidas[i]) ?? atual.ia[m.trim()]?.saida ?? null;
    if (m.trim() && e !== null && s !== null) novo.ia[m.trim()] = { entrada: e, saida: s };
  });
  for (const [k] of Object.entries(atual.transcricao)) {
    const v = num(f.get(`tr_${k}`));
    if (v !== null) novo.transcricao[k] = v;
  }
  for (const [k] of Object.entries(atual.voz)) {
    const v = num(f.get(`vz_${k}`));
    if (v !== null) novo.voz[k] = v;
  }
  await salvarPrecos(novo);
  revalidatePath("/custos");
  return { ok: true, mensagem: "Preços salvos. Valem para os próximos gastos." };
}

export async function restaurarPrecos() {
  await exigirUsuario();
  await apagarPrecos();
  revalidatePath("/custos");
}
