-- Add category to raw_materials
alter table public.raw_materials 
add column if not exists category text;

-- Create stock_movements table
create table if not exists public.stock_movements (
  id uuid default gen_random_uuid() primary key,
  material_id uuid references public.raw_materials(id) on delete cascade not null,
  type text not null check (type in ('IN', 'OUT', 'ADJUSTMENT')), -- IN: Compra/Entrada, OUT: Uso/Salida, ADJUSTMENT: Corrección
  quantity numeric not null,
  reason text,
  user_id text, -- Store user identifier/name for audit
  created_at timestamptz default now()
);

-- Enable RLS
alter table public.stock_movements enable row level security;

-- Create policy to allow all access (consistent with current pattern)
create policy "Enable all access for all users"
on public.stock_movements
for all
using (true)
with check (true);

-- Grant permissions
grant all on public.stock_movements to anon, authenticated, service_role;
