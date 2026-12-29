-- =====================================================================
-- CARLAND 1601 · MIGRACIÓN v10 · VISITAS POR PRODUCTO + SEGUIMIENTO DE PEDIDO
--
--  1) Visitas: cuenta cuántas veces se abre cada producto en la tienda
--     (por día). Solo tú ves los números (panel > 👁 Visitas).
--  2) Seguimiento: cada venta recibe un código secreto. El cliente entra a
--     tu tienda con ?pedido=CÓDIGO y ve en qué estado va su pedido.
--     NO se muestra teléfono, dirección ni precios: solo el primer nombre,
--     los productos y el estado.
--
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Es seguro ejecutarlo varias veces y NO borra ni cambia datos existentes.
-- Requisito: migración v8 (entregas).
-- =====================================================================

-- ---------- 1) VISITAS ----------
create table if not exists public.visitas_producto (
  dia             date not null,
  producto_key    text not null,
  producto_nombre text not null,
  vistas          int  not null default 0,
  primary key (dia, producto_key)
);
alter table public.visitas_producto enable row level security;
drop policy if exists visitas_admin_leer on public.visitas_producto;
create policy visitas_admin_leer on public.visitas_producto for select to authenticated using (true);

create or replace function public.registrar_vista(p_key text, p_nombre text)
returns void language plpgsql security definer set search_path = public as $$
begin
  p_key := left(btrim(coalesce(p_key,'')), 300);
  p_nombre := left(btrim(coalesce(p_nombre,'')), 160);
  if p_key = '' or p_nombre = '' then return; end if;
  insert into public.visitas_producto (dia, producto_key, producto_nombre, vistas)
  values ((now() at time zone 'America/Tegucigalpa')::date, p_key, p_nombre, 1)
  on conflict (dia, producto_key) do update set vistas = public.visitas_producto.vistas + 1;
end $$;
revoke all on function public.registrar_vista(text,text) from public;
grant execute on function public.registrar_vista(text,text) to anon, authenticated;

-- ---------- 2) SEGUIMIENTO DE PEDIDO ----------
alter table public.ventas add column if not exists seguimiento_codigo text;
update public.ventas set seguimiento_codigo = substr(replace(gen_random_uuid()::text,'-',''),1,16)
 where seguimiento_codigo is null;
alter table public.ventas alter column seguimiento_codigo
  set default substr(replace(gen_random_uuid()::text,'-',''),1,16);
create unique index if not exists ventas_seguimiento_codigo_uq on public.ventas (seguimiento_codigo);

create or replace function public.estado_pedido(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.ventas%rowtype; items jsonb; paso int; txt text;
begin
  p_codigo := btrim(coalesce(p_codigo,''));
  if length(p_codigo) < 10 then return null; end if;
  select * into v from public.ventas where seguimiento_codigo = p_codigo;
  if not found or v.estado = 'anulada' then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('nombre', i.producto_nombre, 'cantidad', i.cantidad)), '[]'::jsonb)
    into items from public.venta_items i where i.venta_id = v.id;
  if v.entrega_tipo = 'envio' then
    if v.entrega_estado = 'entregado' then paso := 3; txt := 'Entregado';
    elsif v.entrega_estado = 'enviado' then paso := 2; txt := 'Enviado, va en camino';
    else paso := 1; txt := 'Preparando tu envío'; end if;
  elsif v.entrega_tipo = 'tienda' then
    if v.entrega_estado = 'entregado' then paso := 3; txt := 'Entregado';
    else paso := 2; txt := 'Listo para recoger en tienda'; end if;
  else
    paso := 1; txt := 'Pedido registrado';
  end if;
  return jsonb_build_object(
    'nombre', split_part(btrim(coalesce(v.cliente_nombre,'')), ' ', 1),
    'fecha', v.fecha, 'tipo', v.entrega_tipo, 'paso', paso, 'estado', txt,
    'actualizado', v.entrega_confirmada_at, 'items', items);
end $$;
revoke all on function public.estado_pedido(text) from public;
grant execute on function public.estado_pedido(text) to anon, authenticated;
