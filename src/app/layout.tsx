import type { Metadata, Viewport } from "next";

import { CorDaBarra } from "@/components/tema";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Garimpo", template: "%s · Garimpo" },
  description: "Prospecção do começo ao fim: acha o negócio, gera a prévia, conversa e cobra.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1013" },
  ],
  // Usa a tela inteira do celular, e o teclado encolhe a página em vez de cobrir o campo.
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Tema e menu recolhido aplicados antes da primeira pintura (sem piscar). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("garimpo:tema");if(t)document.documentElement.dataset.tema=t;var m=localStorage.getItem("garimpo:menu");if(m)document.documentElement.dataset.menu=m}catch(e){}`,
          }}
        />
      </head>
      <body suppressHydrationWarning>
        {children}
        <CorDaBarra />
      </body>
    </html>
  );
}
