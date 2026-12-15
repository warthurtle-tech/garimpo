import type { NomeIcone } from "@/components/icones";

/**
 * Telas que existem e funcionam, mas não aparecem no menu. Ficam listadas em
 * Conta e sistema. Para devolver uma ao menu, basta tirar a linha dela daqui.
 */
export const FORA_DO_MENU: { href: string; nome: string; icone: NomeIcone; texto: string }[] = [
  { href: "/chaves", nome: "API e chaves", icone: "chaves", texto: "As chaves do montador de sites e de outros programas que usam o Garimpo." },
  { href: "/skills", nome: "Skills dos agentes", icone: "skills", texto: "Manuais que a IA lê quando você pede uma sugestão numa conversa. O bot não usa." },
  { href: "/obrigado", nome: "Obrigado e novidades", icone: "estrela", texto: "O que mudou em cada versão do Garimpo." },
  { href: "/pedagio", nome: "Pedágio", icone: "pedagio", texto: "Jeitos de ajudar quem criou o Garimpo." },
];
