import { PainelVisaoGeral } from "@/components/visao-geral";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Visão geral" };

export default async function VisaoGeral() {
  await exigirUsuario();
  return <PainelVisaoGeral />;
}
