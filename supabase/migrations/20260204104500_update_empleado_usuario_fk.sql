do $$
declare
  fk_name text;
begin
  select conname
    into fk_name
  from pg_constraint
  where conrelid = 'public.empleados'::regclass
    and contype = 'f'
    and conkey @> array[
      (select attnum from pg_attribute
       where attrelid = 'public.empleados'::regclass
         and attname = 'usuario_id')
    ]::smallint[];

  if fk_name is not null then
    execute format('alter table public.empleados drop constraint %I', fk_name);
  end if;
end $$;

alter table public.empleados
  add constraint empleados_usuario_id_fkey
  foreign key (usuario_id) references public.empleados(id) on delete set null;
