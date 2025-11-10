-- Crear esquema sandbox y clonar estructura de tablas del esquema public

create schema if not exists sandbox;

-- Opcional: garantizar permisos mínimos (ajustar según necesidades)
grant usage on schema sandbox to postgres, service_role, authenticated, anon;

do $$
declare
  tbl record;
  seq_col record;
  seq_name text;
begin
  for tbl in
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_type = 'BASE TABLE'
      and table_name not in ('schema_migrations')
  loop
    if not exists (
      select 1
      from information_schema.tables
      where table_schema = 'sandbox'
        and table_name = tbl.table_name
    ) then
      execute format(
        'create table sandbox.%I (like public.%I including all);',
        tbl.table_name,
        tbl.table_name
      );
    end if;

    for seq_col in
      select
        column_name,
        pg_get_serial_sequence(format('public.%I', tbl.table_name), column_name) as seq_full_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = tbl.table_name
        and column_default like 'nextval%%'
    loop
      if seq_col.seq_full_name is null then
        continue;
      end if;

      seq_name := split_part(seq_col.seq_full_name, '.', 2);

      execute format('create sequence if not exists sandbox.%I;', seq_name);

      execute format(
        'alter sequence sandbox.%I owned by sandbox.%I.%I;',
        seq_name,
        tbl.table_name,
        seq_col.column_name
      );

      execute format(
        'alter table sandbox.%I alter column %I set default nextval(''sandbox.%I''::regclass);',
        tbl.table_name,
        seq_col.column_name,
        seq_name
      );
    end loop;

    execute format('alter table sandbox.%I enable row level security;', tbl.table_name);
  end loop;
end $$;

