import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle } from "lucide-react"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

// Elevación al hover: 1px de subida + sombra corta. Solo en variantes con
// superficie propia; ghost y link no tienen fondo y no deben "flotar".
// `hover:` de Tailwind v4 ya va detrás de `@media (hover: hover)`, así que
// no se queda pegado en touch. Con reduced-motion no se mueve.
const elevar =
  "hover:-translate-y-px hover:shadow-[0_4px_12px_rgb(9_9_11/0.12)] dark:hover:shadow-[0_4px_14px_rgb(0_0_0/0.5)] motion-reduce:hover:translate-y-0"

const buttonVariants = cva(
  // Pill (`rounded-full`) en TODOS los botones del sitio. Los contenedores
  // (cards, inputs, modales) usan la escala `--r-*`: el contraste entre
  // superficie recta y acción redondeada es lo que hace legible el botón.
  // Presión: scale 0.97 (feedback de "te escuché"), transición corta y solo
  // de propiedades del compositor + color. Nunca `transition-all`.
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,opacity,translate,scale] duration-(--motion-duration-press) ease-(--motion-ease-standard) active:scale-[0.97] motion-reduce:active:scale-100 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-busy:disabled:opacity-80 aria-busy:cursor-progress aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: cn("bg-primary text-primary-foreground hover:bg-primary/90", elevar),
        // Acción AFIRMATIVA que compromete algo — SIEMPRE verde:
        // Guardar, Confirmar, Aceptar, Registrar, Entregar, Agregar, Crear,
        // Enviar, Cargar, Marcar como… (ver la tabla completa en globals.css)
        success: cn(
          "bg-success text-success-foreground hover:bg-success/90 focus-visible:ring-success/40",
          elevar
        ),
        // Acento de marca: acciones principales de negocio (Nuevo pedido…).
        brand: cn(
          "bg-brand text-brand-foreground hover:bg-brand/90 focus-visible:ring-brand/40",
          elevar
        ),
        destructive: cn(
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40",
          elevar
        ),
        outline: cn(
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
          elevar
        ),
        secondary: cn("bg-secondary text-secondary-foreground hover:bg-secondary/80", elevar),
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
        whatsapp: cn(
          "bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90 focus-visible:ring-whatsapp/40",
          elevar
        ),
        link: "text-primary underline-offset-4 hover:underline active:scale-100",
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
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /**
     * Acción en curso: muestra un spinner, marca `aria-busy` y deshabilita el
     * botón para evitar el doble envío. Con `asChild` no se inyecta el spinner
     * (Slot exige un único hijo): solo se marcan `aria-busy` y `data-loading`,
     * y el hijo decide cómo mostrarlo.
     */
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-loading={loading ? "" : undefined}
      aria-busy={loading || undefined}
      disabled={asChild ? disabled : disabled || loading}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <LoaderCircle aria-hidden="true" className="animate-spin" />}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
