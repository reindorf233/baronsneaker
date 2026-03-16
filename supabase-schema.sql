-- ═══════════════════════════════════════════════════════════
--  BARON SNEAKERS — Supabase Schema
--  Paste this entire file into:
--  Supabase Dashboard → SQL Editor → New Query → Run
-- ═══════════════════════════════════════════════════════════

-- ── EXTENSIONS ──────────────────────────────────────────────
create extension if not exists "uuid-ossp";


-- ══════════════════════════════════════════
--  TABLE: products
-- ══════════════════════════════════════════
create table if not exists products (
  id            uuid primary key default uuid_generate_v4(),
  sku           text unique not null,
  name          text not null,
  brand         text,
  model         text,
  colorway      text,
  style         text,                        -- Low / High / Dunk / Jordan1
  description   text,
  supplier_notes text,

  -- Pricing
  cfa_price     numeric(10,2) not null default 0,
  exchange_rate numeric(6,3)  not null default 22.8,
  ghs_cost      numeric(10,2) generated always as (cfa_price * exchange_rate) stored,
  markup_pct    numeric(5,2)  not null default 30,
  retail_price  numeric(10,2) not null default 0,   -- set by server after rounding

  -- Wholesale
  wholesale_price numeric(10,2),
  moq           integer not null default 6,

  -- Sizes: stored as JSONB e.g. {"39":2,"40":3,"41":0}
  sizes         jsonb not null default '{"39":0,"40":0,"41":0,"42":0,"43":0,"44":0,"45":0}',
  total_stock   integer generated always as (
    coalesce((sizes->>'39')::int,0) +
    coalesce((sizes->>'40')::int,0) +
    coalesce((sizes->>'41')::int,0) +
    coalesce((sizes->>'42')::int,0) +
    coalesce((sizes->>'43')::int,0) +
    coalesce((sizes->>'44')::int,0) +
    coalesce((sizes->>'45')::int,0)
  ) stored,

  -- Images: array of Supabase Storage URLs
  images        text[] default '{}',

  -- Tags / Status
  tag           text check (tag in ('NEW','HOT','LIMITED','SALE')),
  status        text not null default 'draft'
                check (status in ('draft','published','sold_out','low_stock')),

  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

-- Auto-update updated_at
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger products_updated_at
  before update on products
  for each row execute function update_updated_at();


-- ══════════════════════════════════════════
--  TABLE: users  (customers)
-- ══════════════════════════════════════════
create table if not exists users (
  id            uuid primary key references auth.users(id) on delete cascade,
  name          text,
  email         text unique not null,
  phone         text,
  address       text,

  -- Wholesale
  is_wholesale  boolean default false,
  business_name text,
  whatsapp      text,
  expected_volume integer,
  wholesale_approved_at timestamptz,

  created_at    timestamptz default now()
);


-- ══════════════════════════════════════════
--  TABLE: wholesale_applications
-- ══════════════════════════════════════════
create table if not exists wholesale_applications (
  id            uuid primary key default uuid_generate_v4(),
  business_name text not null,
  contact_name  text not null,
  email         text not null,
  whatsapp      text not null,
  expected_volume integer,
  status        text default 'pending' check (status in ('pending','approved','rejected')),
  created_at    timestamptz default now()
);


-- ══════════════════════════════════════════
--  TABLE: orders
-- ══════════════════════════════════════════
create table if not exists orders (
  id              uuid primary key default uuid_generate_v4(),
  order_number    text unique not null,   -- e.g. BS-1047
  user_id         uuid references users(id),

  -- Customer info (snapshot at order time)
  customer_name   text not null,
  customer_email  text,
  customer_phone  text not null,
  delivery_address text,

  -- Items: [{product_id, name, size, qty, unit_price}]
  items           jsonb not null default '[]',

  -- Pricing
  subtotal        numeric(10,2) not null,
  shipping_fee    numeric(10,2) not null default 30,
  total           numeric(10,2) not null,

  -- Payment
  payment_method  text check (payment_method in ('card','momo','ussd','bank_transfer')),
  payment_status  text not null default 'pending'
                  check (payment_status in ('pending','paid','failed','refunded')),
  paystack_ref    text,

  -- Fulfillment
  order_status    text not null default 'pending'
                  check (order_status in ('pending','paid','processing','shipped','delivered','cancelled')),

  is_wholesale    boolean default false,
  notes           text,

  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

create trigger orders_updated_at
  before update on orders
  for each row execute function update_updated_at();

-- Auto-generate order number
create sequence if not exists order_seq start 1000;

create or replace function set_order_number()
returns trigger language plpgsql as $$
begin
  if new.order_number is null or new.order_number = '' then
    new.order_number = 'BS-' || nextval('order_seq');
  end if;
  return new;
end;
$$;

create trigger orders_set_number
  before insert on orders
  for each row execute function set_order_number();


-- ══════════════════════════════════════════
--  TABLE: settings
-- ══════════════════════════════════════════
create table if not exists settings (
  key   text primary key,
  value text not null
);

-- Default settings
insert into settings (key, value) values
  ('exchange_rate',    '22.8'),
  ('markup_pct',       '30'),
  ('round_to',         '10'),
  ('moq',              '6'),
  ('shipping_accra',   '30'),
  ('shipping_other',   '60'),
  ('whatsapp_number',  '+233244000000')
on conflict (key) do nothing;


-- ══════════════════════════════════════════
--  ROW LEVEL SECURITY
-- ══════════════════════════════════════════

-- Products: anyone can read published, only service role can write
alter table products enable row level security;

create policy "Public can view published products"
  on products for select
  using (status = 'published');

create policy "Service role full access on products"
  on products for all
  using (auth.role() = 'service_role');


-- Orders: users see their own orders, service role sees all
alter table orders enable row level security;

create policy "Users see own orders"
  on orders for select
  using (auth.uid() = user_id);

create policy "Users can create orders"
  on orders for insert
  with check (true);

create policy "Service role full access on orders"
  on orders for all
  using (auth.role() = 'service_role');


-- Users profile: users manage their own
alter table users enable row level security;

create policy "Users manage own profile"
  on users for all
  using (auth.uid() = id);

create policy "Service role full access on users"
  on users for all
  using (auth.role() = 'service_role');


-- Settings: public read, service role write
alter table settings enable row level security;

create policy "Public can read settings"
  on settings for select using (true);

create policy "Service role can update settings"
  on settings for all
  using (auth.role() = 'service_role');


-- Wholesale applications: insert only for anon, service role reads all
alter table wholesale_applications enable row level security;

create policy "Anyone can apply for wholesale"
  on wholesale_applications for insert with check (true);

create policy "Service role manages applications"
  on wholesale_applications for all
  using (auth.role() = 'service_role');


-- ══════════════════════════════════════════
--  STORAGE BUCKET for product images
-- ══════════════════════════════════════════
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "Public can view product images"
  on storage.objects for select
  using (bucket_id = 'product-images');

create policy "Service role can upload product images"
  on storage.objects for insert
  using (bucket_id = 'product-images' and auth.role() = 'service_role');

create policy "Service role can delete product images"
  on storage.objects for delete
  using (bucket_id = 'product-images' and auth.role() = 'service_role');


-- ══════════════════════════════════════════
--  SAMPLE PRODUCTS (optional — delete if not needed)
-- ══════════════════════════════════════════
insert into products (sku, name, brand, colorway, style, cfa_price, exchange_rate, markup_pct, retail_price, wholesale_price, tag, status, sizes) values
('AJ1HRB-001', 'Air Jordan 1 High', 'Jordan', 'Red/Black', 'High', 18000, 22.8, 30, 530, 420, 'NEW', 'published', '{"39":2,"40":3,"41":2,"42":1,"43":2,"44":1,"45":0}'),
('NDLPND-002', 'Nike Dunk Low', 'Nike', 'Panda White/Black', 'Low', 14200, 22.8, 30, 420, 340, 'HOT', 'published', '{"39":1,"40":3,"41":3,"42":2,"43":1,"44":2,"45":1}'),
('AY350BW-003', 'Adidas Yeezy 350 V2', 'Adidas', 'Bone/White', 'Low', 21600, 22.8, 30, 640, 510, 'LIMITED', 'published', '{"39":0,"40":1,"41":2,"42":1,"43":0,"44":1,"45":0}'),
('AJ4MB-004', 'Air Jordan 4 Retro', 'Jordan', 'Military Blue', 'High', 24200, 22.8, 30, 720, 570, 'NEW', 'published', '{"39":0,"40":2,"41":2,"42":3,"43":2,"44":1,"45":1}'),
('NAM90TB-005', 'Nike Air Max 90', 'Nike', 'Triple Black', 'Low', 11800, 22.8, 30, 350, 280, NULL, 'published', '{"39":3,"40":3,"41":3,"42":3,"43":3,"44":3,"45":2}'),
('NB550WG-006', 'New Balance 550', 'New Balance', 'White/Grey', 'Low', 10800, 22.8, 30, 320, 255, 'SALE', 'published', '{"39":2,"40":2,"41":3,"42":2,"43":2,"44":1,"45":0}')
on conflict (sku) do nothing;
