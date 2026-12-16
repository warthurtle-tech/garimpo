import { BrainIcon, KeyRoundIcon, StarIcon, TicketIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Telas que existem e funcionam, mas não aparecem no menu. Ficam listadas em
 * Conta. Para devolver uma ao menu, basta tirar a linha dela daqui.
 */
export const FORA_DO_MENU: { href: string; nome: string; icone: ReactNode; texto: string }[] = [
  { href: "/chaves", nome: "API e chaves", icone: <KeyRoundIcon />, texto: "As chaves do montador de sites e de outros programas que usam o Garimpo." },
  { href: "/skills", nome: "Skills", icone: <BrainIcon />, texto: "Manuais que a IA lê quando você pede uma sugestão numa conversa. O bot não usa." },
  { href: "/obrigado", nome: "Obrigado e novidades", icone: <StarIcon />, texto: "O que mudou em cada versão do Garimpo." },
  { href: "/pedagio", nome: "Pedágio", icone: <TicketIcon />, texto: "Jeitos de ajudar quem criou o Garimpo." },
];
