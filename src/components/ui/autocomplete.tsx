"use client"

import * as React from "react"
import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete"
import { cn } from "cn"

import { Input } from "@/components/ui/input"

// Campo de texto livre com sugestões (o combobox do shadcn obriga a escolher uma).
const Autocomplete = AutocompletePrimitive.Root

function AutocompleteInput({
  onKeyDown,
  ...props
}: AutocompletePrimitive.Input.Props) {
  return (
    <AutocompletePrimitive.Input
      render={<Input />}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        // Com a lista fechada, o Esc é da janela em volta. O padrão apagaria o texto.
        if (
          event.key === "Escape" &&
          event.currentTarget.getAttribute("aria-expanded") !== "true"
        )
          event.preventBaseUIHandler()
      }}
      {...props}
    />
  )
}

function AutocompleteContent({
  className,
  sideOffset = 6,
  ...props
}: AutocompletePrimitive.List.Props &
  Pick<AutocompletePrimitive.Positioner.Props, "sideOffset">) {
  return (
    <AutocompletePrimitive.Portal>
      <AutocompletePrimitive.Positioner
        align="start"
        sideOffset={sideOffset}
        className="isolate z-50"
      >
        <AutocompletePrimitive.Popup
          data-slot="autocomplete-content"
          className="w-(--anchor-width) max-w-(--available-width) overflow-hidden rounded-md bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 data-empty:hidden"
        >
          <AutocompletePrimitive.List
            data-slot="autocomplete-list"
            className={cn(
              "max-h-[min(--spacing(72),var(--available-height))] scroll-py-1 overflow-y-auto overscroll-contain p-1",
              className
            )}
            {...props}
          />
        </AutocompletePrimitive.Popup>
      </AutocompletePrimitive.Positioner>
    </AutocompletePrimitive.Portal>
  )
}

function AutocompleteItem({
  className,
  ...props
}: AutocompletePrimitive.Item.Props) {
  return (
    <AutocompletePrimitive.Item
      data-slot="autocomplete-item"
      className={cn(
        "flex w-full cursor-pointer items-center gap-1.5 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground pointer-coarse:min-h-11",
        className
      )}
      {...props}
    />
  )
}

export {
  Autocomplete,
  AutocompleteInput,
  AutocompleteContent,
  AutocompleteItem,
}
