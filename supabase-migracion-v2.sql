-- =====================================================================
-- CARLAND 1601 · MIGRACIÓN v2
-- Métodos de pago, facturas con número correlativo y cierre de caja.
--
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Es seguro ejecutarlo más de una vez y NO borra ningún dato existente.
-- Requisito: haber ejecutado antes supabase-schema.sql (tablas base).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) VENTAS: método de pago, banco y referencia
--    Las ventas antiguas quedan con metodo_pago = NULL (se muestran como
--    "Sin dato"); no se supone que fueran en efectivo.
-- ---------------------------------------------------------------------
alter table public.ventas add column if not exists metodo_pago      text;
alter table public.ventas add column if not exists banco            text;
alter table public.ventas add column if not exists referencia_pago  text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ventas_metodo_pago_chk') then
    alter table public.ventas add constraint ventas_metodo_pago_chk
      check (metodo_pago is null or metodo_pago in ('Efectivo','Transferencia'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'ventas_banco_chk') then
    -- Transferencia => banco obligatorio y válido. Cualquier otro caso => sin banco.
    alter table public.ventas add constraint ventas_banco_chk
      check (
        (coalesce(metodo_pago,'') = 'Transferencia'
           and coalesce(banco in ('BAC','OCCIDENTE','BAMPAIS','ATLÁNTIDA'), false))
        or (coalesce(metodo_pago,'') <> 'Transferencia' and banco is null)
      );
  end if;

  if not exists (select 1 from pg_constraint where conname = 'ventas_referencia_chk') then
    alter table public.ventas add constraint ventas_referencia_chk
      check (referencia_pago is null
             or (coalesce(metodo_pago,'') = 'Transferencia'
                 and char_length(referencia_pago) between 1 and 40));
  end if;
end $$;

create index if not exists ventas_metodo_idx on public.ventas (metodo_pago, fecha desc);

-- ---------------------------------------------------------------------
-- 2) VENTA_ITEMS: categoría (para "Clientes potenciales")
--    Las líneas antiguas quedan en NULL; el panel las clasifica leyendo
--    el catálogo actual por nombre/imagen.
-- ---------------------------------------------------------------------
alter table public.venta_items add column if not exists categoria text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'venta_items_categoria_chk') then
    alter table public.venta_items add constraint venta_items_categoria_chk
      check (categoria is null
             or categoria in ('Autos','Control Remoto','Motocicletas','Rastras','Otros'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3) FACTURAS
-- ---------------------------------------------------------------------
-- 3a) Datos del negocio que salen en la factura (una sola fila).
--     RTN, CAI y rango quedan VACÍOS: los llenas tú en la pestaña Facturas.
create table if not exists public.factura_config (
  id               integer primary key default 1 check (id = 1),
  nombre_comercial text not null default 'CARLAND.1601' check (char_length(nombre_comercial) between 1 and 80),
  razon_social     text not null default '' check (char_length(razon_social) <= 120),
  rtn              text not null default '' check (char_length(rtn) <= 30),
  cai              text not null default '' check (char_length(cai) <= 60),
  rango_desde      text not null default '' check (char_length(rango_desde) <= 40),
  rango_hasta      text not null default '' check (char_length(rango_hasta) <= 40),
  fecha_limite     date,
  direccion        text not null default '' check (char_length(direccion) <= 200),
  telefono         text not null default '' check (char_length(telefono) <= 40),
  correo           text not null default '' check (char_length(correo) <= 120),
  prefijo          text not null default '' check (char_length(prefijo) <= 20),
  pie              text not null default '' check (char_length(pie) <= 300),
  updated_at       timestamptz not null default now()
);
insert into public.factura_config (id) values (1) on conflict (id) do nothing;

-- 3b) Contador correlativo (nadie fuera de la función puede tocarlo).
create table if not exists public.factura_contador (
  id     integer primary key default 1 check (id = 1),
  ultimo bigint  not null default 0 check (ultimo >= 0)
);
insert into public.factura_contador (id, ultimo) values (1, 0) on conflict (id) do nothing;

-- 3c) Facturas emitidas (copia fija de los datos al momento de emitir).
create table if not exists public.facturas (
  id               uuid primary key default gen_random_uuid(),
  numero           bigint      not null unique,
  numero_fmt       text        not null unique,
  venta_id         uuid        not null unique references public.ventas(id) on delete restrict,
  fecha            date        not null,
  cliente_nombre   text        not null,
  cliente_telefono text        not null,
  total            numeric(12,2) not null check (total >= 0),
  metodo_pago      text        check (metodo_pago is null or metodo_pago in ('Efectivo','Transferencia')),
  banco            text        check (banco is null or banco in ('BAC','OCCIDENTE','BAMPAIS','ATLÁNTIDA')),
  referencia_pago  text,
  detalle          jsonb       not null,
  emisor           jsonb       not null default '{}'::jsonb,
  estado           text        not null default 'emitida' check (estado in ('emitida','anulada')),
  created_at       timestamptz not null default now()
);
create index if not exists facturas_fecha_idx on public.facturas (fecha desc);

-- Una factura emitida solo puede cambiar de estado (emitida -> anulada).
create or replace function public.facturas_solo_estado()
returns trigger language plpgsql as $$
begin
  if (new.numero, new.numero_fmt, new.venta_id, new.fecha, new.cliente_nombre, new.cliente_telefono,
      new.total, new.metodo_pago, new.banco, new.referencia_pago, new.detalle, new.emisor)
     is distinct from
     (old.numero, old.numero_fmt, old.venta_id, old.fecha, old.cliente_nombre, old.cliente_telefono,
      old.total, old.metodo_pago, old.banco, old.referencia_pago, old.detalle, old.emisor)
  then
    raise exception 'Las facturas emitidas no se pueden modificar.';
  end if;
  return new;
end $$;

drop trigger if exists trg_facturas_solo_estado on public.facturas;
create trigger trg_facturas_solo_estado
  before update on public.facturas
  for each row execute function public.facturas_solo_estado();

-- Si anulas la venta, su factura queda anulada automáticamente.
create or replace function public.ventas_anula_factura()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'anulada' and old.estado is distinct from 'anulada' then
    update public.facturas set estado = 'anulada' where venta_id = new.id and estado <> 'anulada';
  end if;
  return new;
end $$;

drop trigger if exists trg_ventas_anula_factura on public.ventas;
create trigger trg_ventas_anula_factura
  after update of estado on public.ventas
  for each row execute function public.ventas_anula_factura();

-- 3d) Emisión con número correlativo SIN duplicados.
--     La fila del contador se bloquea al actualizarla, así que dos facturas
--     simultáneas nunca reciben el mismo número. Si la venta ya tiene
--     factura, devuelve esa misma (no crea otra).
create or replace function public.crear_factura(p_venta_id uuid)
returns public.facturas
language plpgsql
security definer
set search_path = public
as $$
declare
  v   public.ventas%rowtype;
  cfg public.factura_config%rowtype;
  f   public.facturas%rowtype;
  n   bigint;
  det jsonb;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  select * into v from public.ventas where id = p_venta_id for update;
  if not found then raise exception 'La venta no existe.'; end if;
  if v.estado = 'anulada' then raise exception 'No se puede facturar una venta anulada.'; end if;

  select * into f from public.facturas where venta_id = p_venta_id;
  if found then return f; end if;

  select * into cfg from public.factura_config where id = 1;

  select coalesce(jsonb_agg(jsonb_build_object(
           'producto', producto_nombre, 'cantidad', cantidad,
           'precio', precio, 'subtotal', subtotal) order by producto_nombre), '[]'::jsonb)
    into det from public.venta_items where venta_id = p_venta_id;

  update public.factura_contador set ultimo = ultimo + 1 where id = 1 returning ultimo into n;

  insert into public.facturas
    (numero, numero_fmt, venta_id, fecha, cliente_nombre, cliente_telefono, total,
     metodo_pago, banco, referencia_pago, detalle, emisor)
  values
    (n, coalesce(cfg.prefijo,'') || lpad(n::text, 8, '0'), v.id, v.fecha, v.cliente_nombre,
     v.cliente_telefono, v.total, v.metodo_pago, v.banco, v.referencia_pago, det,
     to_jsonb(cfg) - 'id' - 'updated_at')
  returning * into f;

  return f;
end $$;

revoke all on function public.crear_factura(uuid) from public, anon;
grant execute on function public.crear_factura(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4) CIERRE DE CAJA (un cierre por fecha; no se puede editar ni borrar
--    desde el panel. Si te equivocas, corrígelo en Supabase > Table editor).
-- ---------------------------------------------------------------------
create table if not exists public.cierres_caja (
  id                   uuid primary key default gen_random_uuid(),
  fecha                date not null unique,
  ventas_n             integer       not null check (ventas_n >= 0),
  efectivo_ventas      numeric(12,2) not null check (efectivo_ventas >= 0),
  efectivo_n           integer       not null default 0 check (efectivo_n >= 0),
  transferencias_total numeric(12,2) not null check (transferencias_total >= 0),
  transferencias_n     integer       not null default 0 check (transferencias_n >= 0),
  por_banco            jsonb         not null default '{}'::jsonb,
  sin_dato_total       numeric(12,2) not null default 0 check (sin_dato_total >= 0),
  sin_dato_n           integer       not null default 0 check (sin_dato_n >= 0),
  total_vendido        numeric(12,2) not null check (total_vendido >= 0),
  fondo_inicial        numeric(12,2) not null default 0 check (fondo_inicial >= 0),
  efectivo_esperado    numeric(12,2) not null check (efectivo_esperado >= 0),
  efectivo_contado     numeric(12,2) not null check (efectivo_contado >= 0),
  diferencia           numeric(12,2) not null,
  notas                text check (notas is null or char_length(notas) <= 500),
  cerrado_por          text,
  created_at           timestamptz not null default now(),
  constraint cierres_total_chk check (total_vendido = efectivo_ventas + transferencias_total + sin_dato_total),
  constraint cierres_esperado_chk check (efectivo_esperado = fondo_inicial + efectivo_ventas),
  constraint cierres_diferencia_chk check (diferencia = efectivo_contado - efectivo_esperado)
);
create index if not exists cierres_fecha_idx on public.cierres_caja (fecha desc);

-- ---------------------------------------------------------------------
-- 5) SEGURIDAD: solo usuarios con sesión (authenticated). anon = nada.
-- ---------------------------------------------------------------------
alter table public.factura_config   enable row level security;
alter table public.factura_contador enable row level security;
alter table public.facturas         enable row level security;
alter table public.cierres_caja     enable row level security;

drop policy if exists "admin factura_config select" on public.factura_config;
drop policy if exists "admin factura_config update" on public.factura_config;
drop policy if exists "admin facturas select"       on public.facturas;
drop policy if exists "admin cierres select"        on public.cierres_caja;
drop policy if exists "admin cierres insert"        on public.cierres_caja;

create policy "admin factura_config select" on public.factura_config for select to authenticated using (true);
create policy "admin factura_config update" on public.factura_config for update to authenticated using (true) with check (id = 1);
create policy "admin facturas select"       on public.facturas       for select to authenticated using (true);
create policy "admin cierres select"        on public.cierres_caja   for select to authenticated using (true);
create policy "admin cierres insert"        on public.cierres_caja   for insert to authenticated with check (true);
-- factura_contador: sin políticas => ningún usuario del panel puede leerlo ni cambiarlo directo.

revoke all on public.factura_config, public.factura_contador, public.facturas, public.cierres_caja from anon;
revoke all on public.factura_contador from authenticated;
revoke insert, delete, truncate on public.factura_config from authenticated;
revoke insert, update, delete, truncate on public.facturas from authenticated;
revoke update, delete, truncate on public.cierres_caja from authenticated;

-- Avisa a la API de Supabase que hay columnas/tablas/funciones nuevas.
notify pgrst, 'reload schema';
