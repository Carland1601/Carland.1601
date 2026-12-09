-- =====================================================================
-- CARLAND 1601 · MIGRACIÓN v3 · APARTADOS
-- Apartados con abonos, separados de las ventas normales.
--
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Es seguro ejecutarlo más de una vez y NO toca ninguna tabla existente
-- (clientes, ventas, venta_items, facturas, cierres_caja quedan igual).
-- Requisito: haber ejecutado antes supabase-schema.sql y la migración v2.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) TABLAS
-- ---------------------------------------------------------------------
create table if not exists public.apartados (
  id                uuid primary key default gen_random_uuid(),
  cliente_nombre    text          not null check (char_length(cliente_nombre) between 1 and 80),
  cliente_telefono  text          not null check (char_length(cliente_telefono) between 1 and 20),
  producto_nombre   text          not null,
  producto_imagen   text,
  categoria         text,
  cantidad          integer       not null check (cantidad > 0),
  precio_total      numeric(12,2) not null check (precio_total > 0),
  total_abonado     numeric(12,2) not null default 0 check (total_abonado >= 0),
  saldo             numeric(12,2) generated always as (precio_total - total_abonado) stored,
  fecha_apartado    timestamptz   not null default now(),
  estado            text          not null default 'activo' check (estado in ('activo','completado','cancelado')),
  stock_descontado  boolean       not null default false,   -- ya se restaron las unidades del inventario
  stock_devuelto    boolean       not null default false,   -- ya se devolvieron (al cancelar)
  fecha_cierre      timestamptz,
  nota              text check (nota is null or char_length(nota) <= 200),
  created_at        timestamptz   not null default now(),
  constraint apartados_abono_chk check (total_abonado <= precio_total)
);

create table if not exists public.apartado_abonos (
  id             uuid primary key default gen_random_uuid(),
  apartado_id    uuid          not null references public.apartados(id) on delete restrict,
  monto          numeric(12,2) not null check (monto > 0),
  saldo_despues  numeric(12,2) not null check (saldo_despues >= 0),
  nota           text check (nota is null or char_length(nota) <= 200),
  fecha          timestamptz   not null default now()
);

create index if not exists apartados_estado_idx on public.apartados (estado, fecha_apartado desc);
create index if not exists apartados_tel_idx    on public.apartados (cliente_telefono);
create index if not exists abonos_apartado_idx  on public.apartado_abonos (apartado_id, fecha);

-- ---------------------------------------------------------------------
-- 2) FUNCIONES (toda escritura pasa por aquí; cada una bloquea la fila,
--    así dos clics o dos pestañas nunca duplican un abono ni el inventario)
-- ---------------------------------------------------------------------

-- 2a) Crear apartado (+ abono inicial opcional) en una sola operación.
create or replace function public.crear_apartado(
  p_cliente_nombre   text,
  p_cliente_telefono text,
  p_producto_nombre  text,
  p_producto_imagen  text,
  p_categoria        text,
  p_cantidad         integer,
  p_precio_total     numeric,
  p_abono            numeric default 0,
  p_nota             text    default null
) returns public.apartados
language plpgsql security definer set search_path = public as $$
declare
  a public.apartados%rowtype;
  ab numeric(12,2) := round(coalesce(p_abono, 0), 2);
  tot numeric(12,2) := round(coalesce(p_precio_total, 0), 2);
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  if coalesce(trim(p_cliente_nombre), '') = '' then raise exception 'Falta el nombre del cliente.'; end if;
  if coalesce(trim(p_cliente_telefono), '') = '' then raise exception 'Falta el teléfono.'; end if;
  if coalesce(trim(p_producto_nombre), '') = '' then raise exception 'Falta el producto.'; end if;
  if coalesce(p_cantidad, 0) < 1 then raise exception 'La cantidad debe ser 1 o más.'; end if;
  if tot <= 0 then raise exception 'El precio total debe ser mayor que cero.'; end if;
  if ab < 0 then raise exception 'El abono no puede ser negativo.'; end if;
  if ab > tot then raise exception 'El abono no puede ser mayor que el precio total.'; end if;

  insert into public.apartados
    (cliente_nombre, cliente_telefono, producto_nombre, producto_imagen, categoria,
     cantidad, precio_total, total_abonado, nota)
  values
    (trim(p_cliente_nombre), trim(p_cliente_telefono), p_producto_nombre, p_producto_imagen, p_categoria,
     p_cantidad, tot, ab, nullif(trim(coalesce(p_nota, '')), ''))
  returning * into a;

  if ab > 0 then
    insert into public.apartado_abonos (apartado_id, monto, saldo_despues, nota)
    values (a.id, ab, tot - ab, 'Abono inicial');
  end if;

  return a;
end $$;

-- 2b) Registrar un abono (no puede pasar del saldo pendiente).
create or replace function public.apartado_abonar(p_id uuid, p_monto numeric, p_nota text default null)
returns public.apartados
language plpgsql security definer set search_path = public as $$
declare
  a public.apartados%rowtype;
  m numeric(12,2) := round(coalesce(p_monto, 0), 2);
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into a from public.apartados where id = p_id for update;
  if not found then raise exception 'El apartado no existe.'; end if;
  if a.estado <> 'activo' then raise exception 'Este apartado ya está %; no admite más abonos.', a.estado; end if;
  if m <= 0 then raise exception 'El abono debe ser mayor que cero.'; end if;
  if m > a.saldo then raise exception 'El abono (L. %) es mayor que el saldo pendiente (L. %).', m, a.saldo; end if;

  update public.apartados set total_abonado = total_abonado + m where id = p_id returning * into a;
  insert into public.apartado_abonos (apartado_id, monto, saldo_despues, nota)
  values (p_id, m, a.saldo, nullif(trim(coalesce(p_nota, '')), ''));
  return a;
end $$;

-- 2c) Marcar COMPLETADO (solo con saldo en cero y el inventario ya descontado).
create or replace function public.apartado_completar(p_id uuid)
returns public.apartados
language plpgsql security definer set search_path = public as $$
declare a public.apartados%rowtype;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into a from public.apartados where id = p_id for update;
  if not found then raise exception 'El apartado no existe.'; end if;
  if a.estado <> 'activo' then raise exception 'Este apartado ya está %.', a.estado; end if;
  if a.saldo > 0 then raise exception 'Todavía hay un saldo pendiente de L. %.', a.saldo; end if;
  if not a.stock_descontado then raise exception 'El inventario de este apartado aún no se descuenta. Pulsa "Reintentar descuento" primero.'; end if;
  update public.apartados set estado = 'completado', fecha_cierre = now() where id = p_id returning * into a;
  return a;
end $$;

-- 2d) Candado anti doble descuento: devuelve TRUE solo la primera vez.
create or replace function public.apartado_reclamar_descuento(p_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  update public.apartados set stock_descontado = true
   where id = p_id and estado = 'activo' and stock_descontado = false and stock_devuelto = false;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- 2e) Suelta el candado si el descuento en el inventario falló.
create or replace function public.apartado_liberar_descuento(p_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  update public.apartados set stock_descontado = false
   where id = p_id and estado = 'activo' and stock_descontado = true;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- 2f) Cancelar: queda 'cancelado' y, si el inventario se había descontado,
--     marca stock_devuelto = true UNA sola vez (la app devuelve las unidades
--     solo cuando recibe stock_devuelto = true; un segundo intento falla).
create or replace function public.apartado_cancelar(p_id uuid)
returns public.apartados
language plpgsql security definer set search_path = public as $$
declare a public.apartados%rowtype;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into a from public.apartados where id = p_id for update;
  if not found then raise exception 'El apartado no existe.'; end if;
  if a.estado <> 'activo' then raise exception 'Este apartado ya está %; no se puede cancelar de nuevo.', a.estado; end if;
  update public.apartados
     set estado = 'cancelado', fecha_cierre = now(), stock_devuelto = stock_descontado
   where id = p_id returning * into a;
  return a;
end $$;

-- 2g) Deshace una cancelación si la devolución al inventario falló.
create or replace function public.apartado_revertir_cancelacion(p_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  update public.apartados set estado = 'activo', fecha_cierre = null, stock_devuelto = false
   where id = p_id and estado = 'cancelado' and stock_devuelto = true;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- ---------------------------------------------------------------------
-- 3) SEGURIDAD: solo usuarios con sesión pueden LEER; escribir solo a
--    través de las funciones de arriba. anon = nada.
-- ---------------------------------------------------------------------
alter table public.apartados      enable row level security;
alter table public.apartado_abonos enable row level security;

drop policy if exists "admin apartados select" on public.apartados;
drop policy if exists "admin abonos select"    on public.apartado_abonos;
create policy "admin apartados select" on public.apartados       for select to authenticated using (true);
create policy "admin abonos select"    on public.apartado_abonos for select to authenticated using (true);

revoke all on public.apartados, public.apartado_abonos from anon;
revoke insert, update, delete, truncate on public.apartados, public.apartado_abonos from authenticated;

revoke all on function public.crear_apartado(text, text, text, text, text, integer, numeric, numeric, text) from public, anon;
revoke all on function public.apartado_abonar(uuid, numeric, text)  from public, anon;
revoke all on function public.apartado_completar(uuid)              from public, anon;
revoke all on function public.apartado_reclamar_descuento(uuid)     from public, anon;
revoke all on function public.apartado_liberar_descuento(uuid)      from public, anon;
revoke all on function public.apartado_cancelar(uuid)               from public, anon;
revoke all on function public.apartado_revertir_cancelacion(uuid)   from public, anon;

grant execute on function public.crear_apartado(text, text, text, text, text, integer, numeric, numeric, text) to authenticated;
grant execute on function public.apartado_abonar(uuid, numeric, text)  to authenticated;
grant execute on function public.apartado_completar(uuid)              to authenticated;
grant execute on function public.apartado_reclamar_descuento(uuid)     to authenticated;
grant execute on function public.apartado_liberar_descuento(uuid)      to authenticated;
grant execute on function public.apartado_cancelar(uuid)               to authenticated;
grant execute on function public.apartado_revertir_cancelacion(uuid)   to authenticated;

-- Avisa a la API de Supabase que hay tablas/funciones nuevas.
notify pgrst, 'reload schema';
