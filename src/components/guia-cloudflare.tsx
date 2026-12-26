import { ArrowUpRightIcon } from "lucide-react";

import { Recolhido } from "@/components/gaveta";

const N = ({ children }: { children: string }) => <strong className="font-medium text-foreground">{children}</strong>;

const Passos = ({ link }: { link: string }) => (
  <ol className="flex max-w-140 list-decimal flex-col gap-2 pl-5 text-foreground/80 marker:text-muted-foreground">
    <li>
      <a href={link} target="_blank" rel="noreferrer" className="link">
        Abra a criação do token no Cloudflare
        <ArrowUpRightIcon className="ml-0.5 inline size-3.5 align-[-2px]" aria-hidden />
      </a>{" "}
      e escolha a conta onde as prévias vão ficar.
    </li>
    <li>
      Em <N>Permissions</N>, confira se está <N>Account</N>, <N>Cloudflare Pages</N>, <N>Edit</N>. Se abrir em branco, clique em <N>Create Custom Token</N> e marque assim.
    </li>
    <li>
      Em <N>Account Resources</N>, deixe <N>Include</N> e a sua conta.
    </li>
    <li>
      Clique em <N>Continue to summary</N> e em <N>Create Token</N>. O token aparece uma vez só: copie e cole em API token, aqui embaixo.
    </li>
    <li>
      O <N>Account ID</N> fica na página inicial da conta, no menu ao lado do nome, em <N>Copy account ID</N>.
    </li>
  </ol>
);

/** Passo a passo do token do Cloudflare Pages. `link` abre a criação já com a permissão certa marcada; `dobrado`: as chaves já estão salvas, fica só o link para abrir. */
export function GuiaTokenCloudflare({ link, dobrado }: { link: string; dobrado: boolean }) {
  if (!dobrado) return <Passos link={link} />;
  return (
    <Recolhido abrir="Como criar o token" fechar="Esconder o passo a passo">
      <Passos link={link} />
    </Recolhido>
  );
}
