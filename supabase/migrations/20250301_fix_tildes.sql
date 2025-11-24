-- Normalizar tildes en datos de precios
-- Date: 2025-03-01

-- Variedades de sandwiches: actualizar nombres con tilde
UPDATE public.variedad_precios SET variedad = 'Jamón cocido y queso' WHERE variedad = 'Jamon cocido y queso';
UPDATE public.variedad_precios SET variedad = 'Jamón cocido y roquefort' WHERE variedad = 'Jamon cocido y roquefort';
UPDATE public.variedad_precios SET variedad = 'Jamón crudo y queso' WHERE variedad = 'Jamon crudo y queso';
UPDATE public.variedad_precios SET variedad = 'Jamón crudo y ananá' WHERE variedad = 'Jamon crudo y anana';
UPDATE public.variedad_precios SET variedad = 'Jamón crudo y palmitos' WHERE variedad = 'Jamon crudo y palmitos';

-- Catálogo de reventa: corregir nombre con Ñ
UPDATE public.reventa_productos SET nombre = 'PORTEÑO' WHERE nombre IN ('PORTE�''O', 'PORTENO');
