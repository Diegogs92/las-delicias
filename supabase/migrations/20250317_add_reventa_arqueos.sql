-- Asegura helper para updated_at
do $$
begin
  if not exists (
    select 1
    from pg_proc
    where proname = 'set_updated_at'
      and pronamespace = 'public'::regnamespace
  ) then
    create function public.set_updated_at()
    returns trigger
    language plpgsql
    as $fn$
    begin
      new.updated_at = now();
      return new;
    end;
    $fn$;
  end if;
end;
$$;

-- Crea tabla para guardar arqueos de caja de reventa
create table if not exists public.reventa_arqueos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null unique,
  conteos jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

drop trigger if exists reventa_arqueos_set_updated_at on public.reventa_arqueos;

create trigger reventa_arqueos_set_updated_at
before update on public.reventa_arqueos
for each row
execute function public.set_updated_at();
