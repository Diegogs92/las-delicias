-- Bucket para fotos de empleados
insert into storage.buckets (id, name, public)
values ('empleados', 'empleados', true)
on conflict (id) do nothing;

create policy "Public read empleados fotos" on storage.objects
  for select
  using (bucket_id = 'empleados');

create policy "Public insert empleados fotos" on storage.objects
  for insert
  with check (bucket_id = 'empleados');

create policy "Public update empleados fotos" on storage.objects
  for update
  using (bucket_id = 'empleados');

create policy "Public delete empleados fotos" on storage.objects
  for delete
  using (bucket_id = 'empleados');
