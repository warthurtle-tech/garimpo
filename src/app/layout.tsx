import type { Metadata, Viewport } from "next";

import { SegueTema } from "@/components/tema";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";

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

/** Tema aplicado antes da primeira pintura (sem piscar). Sem escolha, vale o do sistema. */
const TEMA = `var t;try{t=localStorage.getItem("garimpo:tema")}catch(e){}document.documentElement.classList.toggle("dark",t?t==="escuro":matchMedia("(prefers-color-scheme: dark)").matches)`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA }} />
      </head>
      <body suppressHydrationWarning>
        <TooltipProvider delay={400}>
          <Toaster>
            {/* isolate: janela, menu e aviso ficam sempre por cima da página. */}
            <div className="isolate">{children}</div>
          </Toaster>
        </TooltipProvider>
        <SegueTema />
      </body>
    </html>
  );
}
