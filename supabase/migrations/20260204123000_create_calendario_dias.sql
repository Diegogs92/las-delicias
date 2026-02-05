create table if not exists public.calendario_dias (
  fecha date primary key,
  es_inhabil boolean not null default false,
  es_feriado boolean not null default false,
  descripcion text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz
);

alter table public.calendario_dias enable row level security;

create policy "Allow anon select calendario_dias" on public.calendario_dias for select using (true);
create policy "Allow anon insert calendario_dias" on public.calendario_dias for insert with check (true);
create policy "Allow anon update calendario_dias" on public.calendario_dias for update using (true);
create policy "Allow anon delete calendario_dias" on public.calendario_dias for delete using (true);
