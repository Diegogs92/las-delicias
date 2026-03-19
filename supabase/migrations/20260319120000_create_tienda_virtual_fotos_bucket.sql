-- Crear bucket público para fotos de productos de la tienda virtual
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'tienda-virtual-fotos',
  'tienda-virtual-fotos',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
ON CONFLICT (id) DO NOTHING;

-- Política: cualquiera puede leer (bucket público)
CREATE POLICY "tienda_virtual_fotos_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'tienda-virtual-fotos');

-- Política: cualquiera puede subir (el control de acceso lo hace la app)
CREATE POLICY "tienda_virtual_fotos_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'tienda-virtual-fotos');

-- Política: cualquiera puede eliminar
CREATE POLICY "tienda_virtual_fotos_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'tienda-virtual-fotos');
