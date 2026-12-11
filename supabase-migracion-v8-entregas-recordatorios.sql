-- =====================================================================
-- CARLAND 1601 · MIGRACIÓN v8 · ENTREGA (ENVÍO / PASA POR TIENDA) Y RECORDATORIOS
--
--  · Cada venta puede llevar una opción de entrega SOLO INFORMATIVA:
--    'ninguna' (sin entrega especial), 'envio' o 'tienda' (pasa por tienda).
--    NO suma costos ni cambia el total de la venta.
--  · Guarda los datos útiles (nombre, teléfono, ciudad, departamento, notas) y su
--    estado: pendiente / enviado / entregado.
--  · Guarda la fecha y hora (timestamptz; se muestra en hora de Honduras) en que
--    confirmaste el envío o la recogida, y la hora del último recordatorio.
--
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Es seguro ejecutarlo varias veces y NO borra ni cambia datos existentes:
-- las ventas anteriores quedan como 'ninguna' (sin recordatorios).
-- Requisitos: supabase-schema.sql y migración v2 (columnas de pago en ventas).
-- =====================================================================

-- 1) Columnas nuevas en ventas
alter table public.ventas add column if not exists entrega_tipo            text not null default 'ninguna';
alter table public.ventas add column if not exists entrega_estado          text;
alter table public.ventas add column if not exists entrega_nombre          text;
alter table public.ventas add column if not exists entrega_telefono        text;
alter table public.ventas add column if not exists entrega_ciudad          text;
alter table public.ventas add column if not exists entrega_departamento    text;
alter table public.ventas add column if not exists entrega_notas           text;
alter table public.ventas add column if not exists entrega_confirmada_at   timestamptz;
alter table public.ventas add column if not exists entrega_ultimo_aviso_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ventas_entrega_tipo_chk') then
    alter table public.ventas add constraint ventas_entrega_tipo_chk
      check (entrega_tipo in ('ninguna','envio','tienda'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ventas_entrega_estado_chk') then
    alter table public.ventas add constraint ventas_entrega_estado_chk
      check (entrega_estado is null or entrega_estado in ('pendiente','enviado','entregado'));
  end if;
  -- ninguna => sin estado | envio => pendiente/enviado/entregado | tienda => pendiente/entregado
  if not exists (select 1 from pg_constraint where conname = 'ventas_entrega_coherente_chk') then
    alter table public.ventas add constraint ventas_entrega_coherente_chk
      check (
        (entrega_tipo = 'ninguna' and entrega_estado is null)
        or (entrega_tipo = 'envio'  and entrega_estado in ('pendiente','enviado','entregado'))
        or (entrega_tipo = 'tienda' and entrega_estado in ('pendiente','entregado')));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ventas_entrega_notas_chk') then
    alter table public.ventas add constraint ventas_entrega_notas_chk
      check (entrega_notas is null or char_length(entrega_notas) <= 300);
  end if;
end $$;

-- 2) Índice solo de lo pendiente (la consulta de recordatorios es siempre sobre esto)
create index if not exists ventas_entrega_pend_idx
  on public.ventas (created_at)
  where entrega_estado = 'pendiente' and estado = 'completada';

-- 3) Confirmar envío / recogida. Una sola vez: si ya estaba confirmada, devuelve la
--    misma fila sin cambiar la fecha y hora original (idempotente).
create or replace function public.venta_confirmar_entrega(p_id uuid)
returns public.ventas
language plpgsql security definer set search_path = public as $$
declare v public.ventas%rowtype;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into v from public.ventas where id = p_id for update;
  if not found then raise exception 'La venta no existe.'; end if;
  if v.estado = 'anulada' then raise exception 'La venta está anulada.'; end if;
  if v.entrega_tipo = 'ninguna' then raise exception 'Esta venta no tiene envío ni recogida en tienda.'; end if;
  if v.entrega_estado <> 'pendiente' then return v; end if;

  update public.ventas
     set entrega_estado = case when entrega_tipo = 'envio' then 'enviado' else 'entregado' end,
         entrega_confirmada_at = now()
   where id = p_id
  returning * into v;
  return v;
end $$;

-- 4) "Aún no": reinicia el reloj del recordatorio (el siguiente llega en 1 h / 18 h).
--    También la usa la app cuando muestra el recordatorio, para que el aviso del
--    servidor y el de la pantalla no se dupliquen.
create or replace function public.venta_entrega_marcar_aviso(p_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  update public.ventas set entrega_ultimo_aviso_at = now()
   where id = p_id and estado = 'completada' and entrega_estado = 'pendiente';
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- 5) Permisos (solo usuarios con sesión). La lectura y el alta siguen por la
--    política existente de ventas ("admin ventas").
revoke all on function public.venta_confirmar_entrega(uuid)     from public, anon;
revoke all on function public.venta_entrega_marcar_aviso(uuid)  from public, anon;
grant execute on function public.venta_confirmar_entrega(uuid)    to authenticated;
grant execute on function public.venta_entrega_marcar_aviso(uuid) to authenticated;

notify pgrst, 'reload schema';
