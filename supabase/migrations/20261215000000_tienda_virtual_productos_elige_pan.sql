-- Elección de pan (blanco / negro) por producto en la tienda virtual.
--
-- Antes esto se decidia buscando la frase "pan blanco ... pan negro" DENTRO del
-- nombre del producto. Era un interruptor escondido en una cadena de texto:
-- renombrar el producto en el backoffice para que la lista se viera mas prolija
-- apagaba el selector sin que nadie se enterara. Eso fue exactamente lo que
-- paso con "Jamon y queso".
--
-- Ahora es una propiedad del producto y el nombre vuelve a ser solo un nombre.
ALTER TABLE public.tienda_virtual_productos
  ADD COLUMN IF NOT EXISTS elige_pan boolean NOT NULL DEFAULT false;

-- Backfill: los productos que HOY funcionan lo hacen por el nombre. Se marcan
-- para que la migracion no apague nada que ya estaba andando.
UPDATE public.tienda_virtual_productos
SET elige_pan = true
WHERE nombre ~* 'pan\s+blanco.*pan\s+negro';
