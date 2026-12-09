-- =====================================================================
-- CARLAND 1601 · Base de datos de ventas y clientes (Supabase)
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Es seguro ejecutarlo más de una vez.
-- El catálogo/existencias siguen en productos.js (tu tienda no cambia).
-- =====================================================================

create extension if not exists pgcrypto;

create table if not exists public.clientes (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  telefono    text not null unique,
  created_at  timestamptz not null default now()
);

create table if not exists public.ventas (
  id               uuid primary key default gen_random_uuid(),
  cliente_id       uuid references public.clientes(id) on delete set null,
  cliente_nombre   text not null,
  cliente_telefono text not null,
  fecha            date not null default current_date,
  total            numeric(12,2) not null check (total >= 0),
  nota             text,
  estado           text not null default 'completada' check (estado in ('completada','anulada')),
  stock_aplicado   boolean not null default false,
  created_at       timestamptz not null default now()
);

create table if not exists public.venta_items (
  id               uuid primary key default gen_random_uuid(),
  venta_id         uuid not null references public.ventas(id) on delete cascade,
  producto_nombre  text not null,
  producto_imagen  text,
  precio           numeric(12,2) not null check (precio >= 0),
  cantidad         integer not null check (cantidad > 0),
  subtotal         numeric(12,2) not null check (subtotal >= 0),
  descontado       boolean not null default false
);

create index if not exists ventas_fecha_idx    on public.ventas (fecha desc);
create index if not exists ventas_tel_idx      on public.ventas (cliente_telefono);
create index if not exists items_venta_idx     on public.venta_items (venta_id);

-- ---------------------------------------------------------------------
-- SEGURIDAD: solo usuarios con sesión iniciada (tú) pueden leer o escribir.
-- Sin sesión, la llave pública NO puede ver ni un solo dato.
-- ---------------------------------------------------------------------
alter table public.clientes     enable row level security;
alter table public.ventas       enable row level security;
alter table public.venta_items  enable row level security;

drop policy if exists "admin clientes"    on public.clientes;
drop policy if exists "admin ventas"      on public.ventas;
drop policy if exists "admin venta_items" on public.venta_items;

create policy "admin clientes"    on public.clientes    for all to authenticated using (true) with check (true);
create policy "admin ventas"      on public.ventas      for all to authenticated using (true) with check (true);
create policy "admin venta_items" on public.venta_items for all to authenticated using (true) with check (true);

revoke all on public.clientes, public.ventas, public.venta_items from anon;
