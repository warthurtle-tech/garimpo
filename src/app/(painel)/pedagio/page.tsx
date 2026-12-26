import { ListaPedagio, type ItemPedagio } from "@/components/pedagio";
import { Cabecalho } from "@/components/blocos";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Pedágio" };

const ITENS: ItemPedagio[] = [
  { id: "x", marca: "x", titulo: "Seguir o @mongarde_ no X", texto: "É onde saem as próximas ferramentas e as skills novas.", acao: "Seguir", link: "https://x.com/mongarde_" },
  { id: "mvd", marca: "mamaevireidev", titulo: "Pôr o seu projeto no ranking", texto: "Cadastre o que você está construindo no mamaevireidev.com.br.", acao: "Cadastrar", link: "https://mamaevireidev.com.br" },
  {
    id: "clara",
    marca: "github",
    titulo: "Dar uma força ao Clara Finance",
    texto: "Projeto de um amigo. Uma estrela no GitHub já ajuda muito.",
    acao: "Ajudar",
    link: "https://github.com/cesaroeduardo/clara-finance?utm_source=mamaevireidev&utm_medium=ranking&utm_campaign=clara-finance&mvd_cid=zVTQdltE9CLQS7Yf",
  },
  { id: "deidegraca", marca: "deidegraca", titulo: "Visitar o deidegraca.com.br", texto: "Dá uma passada lá: é rapidinho e ajuda muito.", acao: "Visitar", link: "https://deidegraca.com.br" },
  { id: "grupo", marca: "whatsapp", titulo: "Entrar na comunidade do X", texto: "O grupo no WhatsApp de quem constrói em público.", acao: "Entrar", link: "https://chat.whatsapp.com/GBKvnYBUEaaBqsJtzibh4r?s=cl&p=i&iam=2" },
];

export default async function Pedagio() {
  await exigirUsuario();
  return (
    <div className="max-w-180">
      <Cabecalho titulo="Pedágio" sub="O Garimpo é aberto e grátis para sempre. O pedágio é outro: não custa nada e ajuda quem faz e quem está começando." />
      <ListaPedagio itens={ITENS} />
    </div>
  );
}
