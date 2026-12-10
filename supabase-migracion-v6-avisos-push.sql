-- =====================================================================
-- CARLAND 1601 · MIGRACIÓN v6 · AVISOS PUSH (apartados por vencer)
-- Guarda los teléfonos que activaron avisos y qué aviso ya se mandó.
--
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Es seguro ejecutarlo más de una vez y NO toca ventas, facturas, caja,
-- inventario, apartados ni abonos. Requisito: migración v3 (apartados).
-- =====================================================================

-- 1) Teléfonos/navegadores que activaron los avisos (uno por dispositivo).
create table if not exists public.push_suscripciones (
  id         uuid primary key default gen_random_uuid(),
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  agente     text,
  created_at timestamptz not null default now()
);

-- 2) Llave PÚBLICA de avisos (la privada nunca se guarda aquí). Una sola fila.
create table if not exists public.push_config (
  id         integer primary key default 1 check (id = 1),
  public_key text not null default ''
);
insert into public.push_config (id) values (1) on conflict (id) do nothing;

-- 3) Registro de avisos ya enviados, para no repetir el mismo aviso de un apartado.
create table if not exists public.apartado_alertas (
  apartado_id uuid not null references public.apartados(id) on delete cascade,
  nivel       text not null check (nivel in ('d3','d1','d0','vencido')),
  enviado_at  timestamptz not null default now(),
  primary key (apartado_id, nivel)
);

-- 4) Seguridad: solo usuarios con sesión; anon = nada.
alter table public.push_suscripciones enable row level security;
alter table public.push_config        enable row level security;
alter table public.apartado_alertas   enable row level security;   -- sin políticas: solo la función del servidor

drop policy if exists "admin push select" on public.push_suscripciones;
drop policy if exists "admin push insert" on public.push_suscripciones;
drop policy if exists "admin push delete" on public.push_suscripciones;
drop policy if exists "admin pushcfg select" on public.push_config;
create policy "admin push select"    on public.push_suscripciones for select to authenticated using (true);
create policy "admin push insert"    on public.push_suscripciones for insert to authenticated with check (true);
create policy "admin push delete"    on public.push_suscripciones for delete to authenticated using (true);
create policy "admin pushcfg select" on public.push_config        for select to authenticated using (true);

revoke all on public.push_suscripciones, public.push_config, public.apartado_alertas from anon;
revoke update, truncate on public.push_suscripciones from authenticated;
revoke insert, update, delete, truncate on public.push_config from authenticated;
revoke all on public.apartado_alertas from authenticated;

notify pgrst, 'reload schema';
