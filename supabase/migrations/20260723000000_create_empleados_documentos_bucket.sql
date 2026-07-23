-- Bucket para certificados de ausencias (empleados_ausencias.certificado_url).
-- Faltaban las policies de Storage: el bucket nunca quedó habilitado para
-- insert/select/update/delete, por eso el upload fallaba con
-- "new row violates row-level security policy".
insert into storage.buckets (id, name, public)
values ('empleados-documentos', 'empleados-documentos', true)
on conflict (id) do nothing;

create policy "Public read empleados documentos" on storage.objects
  for select
  using (bucket_id = 'empleados-documentos');

create policy "Public insert empleados documentos" on storage.objects
  for insert
  with check (bucket_id = 'empleados-documentos');

create policy "Public update empleados documentos" on storage.objects
  for update
  using (bucket_id = 'empleados-documentos');

create policy "Public delete empleados documentos" on storage.objects
  for delete
  using (bucket_id = 'empleados-documentos');
