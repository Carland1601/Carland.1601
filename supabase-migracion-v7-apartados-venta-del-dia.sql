-- =====================================================================
-- CARLAND 1601 · MIGRACIÓN v7 · APARTADOS → VENTA DEL DÍA AL COMPLETARSE
-- (incluye todo lo de la v5: forma de pago en cada abono; si ya corriste la v5
--  corre esta igual, es seguro; si no la corriste, esta la reemplaza).
--
--  · Cada abono guarda su forma de pago: Efectivo o Transferencia (+ banco).
--  · Al COMPLETAR un apartado, lo abonado se registra como VENTA con la fecha
--    de HOY (hora de Honduras), una venta por cada forma de pago usada. Así entra
--    al Historial, a "Hoy", a la Caja y al Dashboard del día en que se completa.
--  · Todo ocurre en una sola operación: o se guarda completo o no se guarda nada.
--
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- NO borra ni cambia datos existentes. Requisitos: migraciones v2, v3 y v4.
-- =====================================================================

-- 1) Columnas nuevas en los abonos
alter table public.apartado_abonos add column if not exists metodo_pago text;
alter table public.apartado_abonos add column if not exists banco       text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'abonos_metodo_chk') then
    alter table public.apartado_abonos add constraint abonos_metodo_chk
      check (metodo_pago is null or metodo_pago in ('Efectivo','Tarjeta','Transferencia'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'abonos_banco_chk') then
    -- Transferencia => banco obligatorio y válido. Cualquier otro caso => sin banco.
    alter table public.apartado_abonos add constraint abonos_banco_chk
      check (
        (coalesce(metodo_pago,'') = 'Transferencia'
           and coalesce(banco in ('BAC','OCCIDENTE','BAMPAIS','ATLÁNTIDA'), false))
        or (coalesce(metodo_pago,'') <> 'Transferencia' and banco is null));
  end if;
end $$;

-- 2) Crear apartado: el abono inicial (si es mayor que cero) exige forma de pago.
drop function if exists public.crear_apartado(text, text, text, text, text, integer, numeric, numeric, text);

create or replace function public.crear_apartado(
  p_cliente_nombre   text,
  p_cliente_telefono text,
  p_producto_nombre  text,
  p_producto_imagen  text,
  p_categoria        text,
  p_cantidad         integer,
  p_precio_total     numeric,
  p_abono            numeric default 0,
  p_nota             text    default null,
  p_metodo           text    default null,
  p_banco            text    default null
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
  if ab > 0 then
    if coalesce(p_metodo, '') not in ('Efectivo','Transferencia') then
      raise exception 'Elige la forma de pago del abono (Efectivo o Transferencia).';
    end if;
    if p_metodo = 'Transferencia' and coalesce(p_banco, '') not in ('BAC','OCCIDENTE','BAMPAIS','ATLÁNTIDA') then
      raise exception 'Elige el banco de la transferencia.';
    end if;
  end if;

  insert into public.apartados
    (cliente_nombre, cliente_telefono, producto_nombre, producto_imagen, categoria,
     cantidad, precio_total, total_abonado, nota)
  values
    (trim(p_cliente_nombre), trim(p_cliente_telefono), p_producto_nombre, p_producto_imagen, p_categoria,
     p_cantidad, tot, ab, nullif(trim(coalesce(p_nota, '')), ''))
  returning * into a;

  if ab > 0 then
    insert into public.apartado_abonos (apartado_id, monto, saldo_despues, nota, metodo_pago, banco)
    values (a.id, ab, tot - ab, 'Abono inicial', p_metodo,
            case when p_metodo = 'Transferencia' then p_banco else null end);
  end if;

  return a;
end $$;

-- 3) Registrar abono: exige forma de pago.
drop function if exists public.apartado_abonar(uuid, numeric, text);

create or replace function public.apartado_abonar(
  p_id     uuid,
  p_monto  numeric,
  p_nota   text default null,
  p_metodo text default null,
  p_banco  text default null
) returns public.apartados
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
  if coalesce(p_metodo, '') not in ('Efectivo','Transferencia') then
    raise exception 'Elige la forma de pago del abono (Efectivo o Transferencia).';
  end if;
  if p_metodo = 'Transferencia' and coalesce(p_banco, '') not in ('BAC','OCCIDENTE','BAMPAIS','ATLÁNTIDA') then
    raise exception 'Elige el banco de la transferencia.';
  end if;

  update public.apartados set total_abonado = total_abonado + m where id = p_id returning * into a;
  insert into public.apartado_abonos (apartado_id, monto, saldo_despues, nota, metodo_pago, banco)
  values (p_id, m, a.saldo, nullif(trim(coalesce(p_nota, '')), ''), p_metodo,
          case when p_metodo = 'Transferencia' then p_banco else null end);
  return a;
end $$;

-- 4) Aviso de pago: ahora también guarda la forma de pago del abono.
--    (Los avisos ya generados no cambian: son copias fijas.)
create or replace function public.apartado_generar_aviso(p_abono_id uuid)
returns public.apartado_avisos
language plpgsql security definer set search_path = public as $$
declare
  ab  public.apartado_abonos%rowtype;
  a   public.apartados%rowtype;
  cfg public.factura_config%rowtype;
  v   public.apartado_avisos%rowtype;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;

  select * into ab from public.apartado_abonos where id = p_abono_id;
  if not found then raise exception 'El abono no existe.'; end if;

  select * into a from public.apartados where id = ab.apartado_id for update;

  select * into v from public.apartado_avisos where abono_id = p_abono_id;
  if found then return v; end if;

  if a.estado = 'cancelado' then raise exception 'No se puede generar un aviso de un apartado cancelado.'; end if;

  select * into cfg from public.factura_config where id = 1;

  insert into public.apartado_avisos (apartado_id, abono_id, datos)
  values (a.id, ab.id, jsonb_build_object(
    'emisor',           to_jsonb(cfg) - 'id' - 'updated_at',
    'apartado_numero',  a.numero,
    'apartado_fecha',   a.fecha_apartado,
    'cliente_nombre',   a.cliente_nombre,
    'cliente_telefono', a.cliente_telefono,
    'producto_nombre',  a.producto_nombre,
    'producto_imagen',  a.producto_imagen,
    'cantidad',         a.cantidad,
    'precio_total',     a.precio_total,
    'abono_monto',      ab.monto,
    'abono_fecha',      ab.fecha,
    'abono_nota',       ab.nota,
    'abono_metodo',     ab.metodo_pago,
    'abono_banco',      ab.banco,
    'total_abonado',    a.precio_total - ab.saldo_despues,
    'saldo',            ab.saldo_despues))
  returning * into v;
  return v;
end $$;

-- 5) Permisos de las funciones nuevas (solo usuarios con sesión).
revoke all on function public.crear_apartado(text, text, text, text, text, integer, numeric, numeric, text, text, text) from public, anon;
revoke all on function public.apartado_abonar(uuid, numeric, text, text, text) from public, anon;
grant execute on function public.crear_apartado(text, text, text, text, text, integer, numeric, numeric, text, text, text) to authenticated;
grant execute on function public.apartado_abonar(uuid, numeric, text, text, text) to authenticated;


-- 6) COMPLETAR: marca el apartado como completado Y registra la(s) venta(s) de HOY.
--    Una venta por cada forma de pago usada en los abonos (así la Caja cuadra:
--    el efectivo va como Efectivo y lo transferido como Transferencia con su banco).
--    El inventario ya se descontó al apartar, por eso no se vuelve a tocar.
create or replace function public.apartado_completar(p_id uuid)
returns public.apartados
language plpgsql security definer set search_path = public as $$
declare
  a    public.apartados%rowtype;
  g    record;
  hoy  date := (now() at time zone 'America/Tegucigalpa')::date;
  cid  uuid;
  vid  uuid;
  cod  text;
  mtd  text;
  prim boolean := true;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into a from public.apartados where id = p_id for update;
  if not found then raise exception 'El apartado no existe.'; end if;
  if a.estado <> 'activo' then raise exception 'Este apartado ya está %.', a.estado; end if;
  if a.saldo > 0 then raise exception 'Todavía hay un saldo pendiente de L. %.', a.saldo; end if;
  if not a.stock_descontado then raise exception 'El inventario de este apartado aún no se descuenta. Pulsa "Reintentar descuento" primero.'; end if;

  -- cliente (si ya existe por teléfono se respeta tal cual)
  insert into public.clientes (nombre, telefono) values (a.cliente_nombre, a.cliente_telefono)
    on conflict (telefono) do nothing;
  select id into cid from public.clientes where telefono = a.cliente_telefono;

  cod := coalesce('AP-' || lpad(to_jsonb(a)->>'numero', 4, '0'), 'apartado');

  for g in
    select metodo_pago, banco, round(sum(monto), 2) as monto
      from public.apartado_abonos
     where apartado_id = p_id
     group by metodo_pago, banco
     order by sum(monto) desc, metodo_pago nulls last
  loop
    -- Tarjeta o abonos antiguos sin forma de pago quedan como "Sin dato" (se aclara en la nota)
    mtd := case when g.metodo_pago in ('Efectivo','Transferencia') then g.metodo_pago else null end;

    insert into public.ventas
      (cliente_id, cliente_nombre, cliente_telefono, fecha, total, nota, stock_aplicado, metodo_pago, banco)
    values
      (cid, a.cliente_nombre, a.cliente_telefono, hoy, g.monto,
       'Apartado ' || cod || ' · ' || a.producto_nombre || ' · pago: ' || coalesce(g.metodo_pago, 'sin dato')
         || case when g.banco is not null then ' ' || g.banco else '' end,
       true, mtd, case when mtd = 'Transferencia' then g.banco else null end)
    returning id into vid;

    if prim then   -- el producto se registra una sola vez (en la venta de mayor monto)
      insert into public.venta_items
        (venta_id, producto_nombre, producto_imagen, precio, cantidad, subtotal, descontado, categoria)
      values
        (vid, a.producto_nombre, a.producto_imagen, round(g.monto / a.cantidad, 2), a.cantidad, g.monto, true,
         case when a.categoria in ('Autos','Control Remoto','Motocicletas','Rastras','Otros') then a.categoria else null end);
      prim := false;
    end if;
  end loop;

  update public.apartados set estado = 'completado', fecha_cierre = now() where id = p_id returning * into a;
  return a;
end $$;

revoke all on function public.apartado_completar(uuid) from public, anon;
grant execute on function public.apartado_completar(uuid) to authenticated;

notify pgrst, 'reload schema';
