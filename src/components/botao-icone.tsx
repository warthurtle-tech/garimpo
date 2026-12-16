"use client";

import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Botão só de ícone: o nome aparece ao passar o mouse e é o que o leitor de tela fala. */
export function BotaoIcone({ nome, variant = "ghost", size = "icon", children, ...props }: ComponentProps<typeof Button> & { nome: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant={variant} size={size} aria-label={nome} {...props} />}>{children}</TooltipTrigger>
      <TooltipContent>{nome}</TooltipContent>
    </Tooltip>
  );
}
