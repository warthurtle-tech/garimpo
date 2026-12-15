import { TelaAviso } from "@/components/tela-aviso";

export const metadata = { title: "Página não encontrada" };

export default function NaoEncontrada() {
  return <TelaAviso titulo="Página não encontrada" texto="O endereço está errado ou o que estava aqui foi apagado." />;
}
