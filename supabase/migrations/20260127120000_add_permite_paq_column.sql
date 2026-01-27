-- Separar "Unidades" y "Paquetes" en columnas independientes.
-- Antes ambos se controlaban con permite_un; ahora permite_un = unidades, permite_paq = paquetes.

ALTER TABLE public.reventa_productos
  ADD COLUMN IF NOT EXISTS permite_paq BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.reventa_productos_salon
  ADD COLUMN IF NOT EXISTS permite_paq BOOLEAN NOT NULL DEFAULT true;

-- Copiar el valor actual de permite_un a permite_paq para mantener coherencia
-- (si un producto permitía "unidades/paquetes", ahora permite ambos por separado)
UPDATE public.reventa_productos SET permite_paq = permite_un;
UPDATE public.reventa_productos_salon SET permite_paq = permite_un;
