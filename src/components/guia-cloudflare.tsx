import { ArrowUpRight } from "lucide-react";

/** Abre a criação do token já com a permissão certa marcada (Cloudflare Pages: Edit). */
const PERMISSOES = encodeURIComponent(JSON.stringify([{ key: "page", type: "edit" }]));
export const LINK_TOKEN_CLOUDFLARE = `https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=${PERMISSOES}&name=${encodeURIComponent("Garimpo - prévias")}`;

const N = ({ children }: { children: string }) => <strong className="font-medium text-tinta">{children}</strong>;

const Passos = () => (
  <ol className="flex max-w-[64ch] list-decimal flex-col gap-2 pl-5 text-[14px] text-tinta-2 marker:text-tinta-3">
    <li>
      <a href={LINK_TOKEN_CLOUDFLARE} target="_blank" rel="noreferrer" className="link">
        Abra a criação do token no Cloudflare
        <ArrowUpRight className="ml-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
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

/** Passo a passo do token do Cloudflare Pages. `dobrado`: as chaves já estão salvas, fica só o link para abrir. */
export function GuiaTokenCloudflare({ dobrado }: { dobrado: boolean }) {
  if (!dobrado) return <Passos />;
  return (
    <details>
      <summary className="toque w-fit cursor-pointer text-[14px] text-tinta-2">Como criar o token</summary>
      <div className="mt-3">
        <Passos />
      </div>
    </details>
  );
}
