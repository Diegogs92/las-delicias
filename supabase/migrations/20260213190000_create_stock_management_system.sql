-- Suppliers for raw materials
create table if not exists public.raw_material_suppliers (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  contact_name text,
  phone text,
  email text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Purchase orders header
create table if not exists public.raw_material_purchase_orders (
  id uuid default gen_random_uuid() primary key,
  supplier_id uuid not null references public.raw_material_suppliers(id) on delete restrict,
  status text not null default 'OPEN' check (status in ('OPEN', 'PARTIAL', 'RECEIVED', 'CANCELLED')),
  expected_date date,
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Purchase order lines
create table if not exists public.raw_material_purchase_order_items (
  id uuid default gen_random_uuid() primary key,
  purchase_order_id uuid not null references public.raw_material_purchase_orders(id) on delete cascade,
  material_id uuid not null references public.raw_materials(id) on delete restrict,
  quantity numeric not null check (quantity > 0),
  unit_cost numeric not null default 0 check (unit_cost >= 0),
  received_quantity numeric not null default 0 check (received_quantity >= 0),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_raw_material_purchase_orders_supplier
  on public.raw_material_purchase_orders (supplier_id);

create index if not exists idx_raw_material_purchase_orders_status
  on public.raw_material_purchase_orders (status);

create index if not exists idx_raw_material_purchase_order_items_order
  on public.raw_material_purchase_order_items (purchase_order_id);

create index if not exists idx_raw_material_purchase_order_items_material
  on public.raw_material_purchase_order_items (material_id);

-- RLS
alter table public.raw_material_suppliers enable row level security;
alter table public.raw_material_purchase_orders enable row level security;
alter table public.raw_material_purchase_order_items enable row level security;

create policy "Enable all access for all users"
on public.raw_material_suppliers
for all
using (true)
with check (true);

create policy "Enable all access for all users"
on public.raw_material_purchase_orders
for all
using (true)
with check (true);

create policy "Enable all access for all users"
on public.raw_material_purchase_order_items
for all
using (true)
with check (true);

grant all on public.raw_material_suppliers to anon, authenticated, service_role;
grant all on public.raw_material_purchase_orders to anon, authenticated, service_role;
grant all on public.raw_material_purchase_order_items to anon, authenticated, service_role;
