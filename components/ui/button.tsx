import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  // Pill (`rounded-full`) en TODOS los botones del sitio. Los contenedores
  // (cards, inputs, modales) mantienen el radio de `--radius`: el contraste
  // entre superficie recta y acción redondeada es lo que hace legible el botón.
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap transition-all active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        // Acción AFIRMATIVA que compromete algo — SIEMPRE verde:
        // Guardar, Confirmar, Aceptar, Registrar, Entregar, Agregar, Crear,
        // Enviar, Cargar, Marcar como… (ver la tabla completa en globals.css)
        success:
          "bg-success text-success-foreground hover:bg-success/90 focus-visible:ring-success/40",
        // Acento de marca: acciones principales de negocio (Nuevo pedido…).
        brand:
          "bg-brand text-brand-foreground hover:bg-brand/90 focus-visible:ring-brand/40",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        // Acciones de icono: apagadas en reposo, se declaran por color al hover.
        // Se usa `/10` y no los tokens `*-muted`: sobre card blanca esos tintes
        // quedaban casi invisibles. La opacidad además se adapta sola en dark.
        "ghost-brand":
          "text-muted-foreground hover:bg-brand/10 hover:text-brand focus-visible:bg-brand/10 focus-visible:text-brand focus-visible:ring-brand/40",
        "ghost-destructive":
          "text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:bg-destructive/10 focus-visible:text-destructive focus-visible:ring-destructive/40",
        // Marca de terceros — ver nota en globals.css.
        whatsapp:
          "bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90 focus-visible:ring-whatsapp/40",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        // El padding horizontal sube un escalón respecto a shadcn: en un pill
        // los extremos redondos comen aire y el texto queda pegado al borde.
        default: "h-9 px-5 py-2 has-[>svg]:px-4",
        xs: "h-6 gap-1 px-2.5 text-xs has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-4 has-[>svg]:px-3",
        lg: "h-10 px-7 has-[>svg]:px-5",
        icon: "size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
