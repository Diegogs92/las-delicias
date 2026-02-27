do $$
declare
  col_data_type text;
  col_udt_name text;
  c record;
begin
  select data_type, udt_name
    into col_data_type, col_udt_name
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'empleados'
    and column_name = 'rol';

  if not found then
    return;
  end if;

  if col_data_type = 'USER-DEFINED' then
    execute format('alter type public.%I add value if not exists ''lector'';', col_udt_name);
  end if;

  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.empleados'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%rol%'
  loop
    execute format('alter table public.empleados drop constraint if exists %I;', c.conname);
  end loop;

  alter table public.empleados
    add constraint empleados_rol_check
    check (rol in ('admin', 'user', 'developer', 'lector'));
end $$;

