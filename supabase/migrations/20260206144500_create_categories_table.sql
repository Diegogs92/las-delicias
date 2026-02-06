-- Create raw_material_categories table
create table if not exists public.raw_material_categories (
  id uuid default gen_random_uuid() primary key,
  name text not null unique,
  created_at timestamptz default now()
);

-- Enable RLS
alter table public.raw_material_categories enable row level security;

-- Create policy to allow all access (consistent with current pattern)
create policy "Enable all access for all users"
on public.raw_material_categories
for all
using (true)
with check (true);

-- Grant permissions
grant all on public.raw_material_categories to anon, authenticated, service_role;

-- Insert default categories
insert into public.raw_material_categories (name) values
('General'),
('Harinas'),
('Lácteos'),
('Especias'),
('Verduras'),
('Carnes'),
('Descartables'),
('Limpieza'),
('Bebidas')
on conflict (name) do nothing;
