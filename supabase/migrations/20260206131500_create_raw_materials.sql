-- Create raw_materials table
create table if not exists public.raw_materials (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  quantity numeric default 0,
  unit text not null, -- 'kg', 'g', 'l', 'unidades'
  min_stock numeric default 0,
  cost numeric default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Enable RLS
alter table public.raw_materials enable row level security;

-- Create policy to allow all access (since we handle auth in client for now, replicating existing pattern)
create policy "Enable all access for all users"
on public.raw_materials
for all
using (true)
with check (true);

-- Grant permissions
grant all on public.raw_materials to anon, authenticated, service_role;
