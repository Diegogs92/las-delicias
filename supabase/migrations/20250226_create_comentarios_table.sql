-- Tabla para feedback enviado desde el footer de la app
create table if not exists public.comentarios (
  id uuid primary key default gen_random_uuid(),
  mensaje text not null,
  autor_nombre text,
  autor_usuario text,
  created_at timestamptz not null default timezone('utc', now())
);

comment on table public.comentarios is 'Comentarios y feedback enviados desde la app';
comment on column public.comentarios.mensaje is 'Texto enviado por la persona usuaria';
comment on column public.comentarios.autor_nombre is 'Nombre a mostrar (usuario actual)';
comment on column public.comentarios.autor_usuario is 'Usuario de login, si aplica';

alter table public.comentarios enable row level security;

create policy "Allow insert from any role" on public.comentarios
  for insert
  with check (true);

create policy "Allow read from any role" on public.comentarios
  for select
  using (true);
