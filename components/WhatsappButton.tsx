import { Button } from '@/components/ui/button';
import { WhatsappIcon } from '@/components/icons/whatsapp';
import { cn } from '@/lib/utils';

type WhatsappButtonProps = {
  /** Teléfono en cualquier formato: se le sacan los no-dígitos. */
  telefono?: string | null;
  /** Mensaje SIN codificar. El componente lo codifica. */
  mensaje?: string | null;
  /** Oculta el texto por debajo de `sm`, para barras de acciones apretadas. */
  labelHiddenOnMobile?: boolean;
  size?: React.ComponentProps<typeof Button>['size'];
  className?: string;
  title?: string;
};

/**
 * Botón único de WhatsApp para todo el sitio.
 *
 * Por qué existe: había tres implementaciones distintas — una con borde verde
 * y el icono `Send` de lucide, otra con `btn-success` y un SVG pegado inline, y
 * otra con el glifo real. Tres formas de hacer lo mismo, tres estéticas.
 *
 * Devuelve `null` si no hay teléfono válido: antes cada llamador tenía que
 * acordarse de chequearlo.
 *
 * El texto es SIEMPRE "WhatsApp" y no se puede cambiar por props, a propósito.
 * Antes decía "Enviar WhatsApp" en una pantalla y "WhatsApp" en otra. Si la
 * etiqueta fuera configurable, la inconsistencia vuelve sola.
 */
export function WhatsappButton({
  telefono,
  mensaje,
  labelHiddenOnMobile = false,
  size = 'sm',
  className,
  title,
}: WhatsappButtonProps) {
  const numero = (telefono ?? '').replace(/\D/g, '');
  if (!numero) return null;

  const href = mensaje
    ? `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
    : `https://wa.me/${numero}`;

  return (
    <Button variant="whatsapp" size={size} className={className} asChild>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={title ?? 'Enviar mensaje de WhatsApp'}
      >
        <WhatsappIcon />
        <span className={cn(labelHiddenOnMobile && 'hidden sm:inline')}>WhatsApp</span>
      </a>
    </Button>
  );
}
