-- =====================================================================
-- CARLAND 1601 · MIGRACIÓN v3
-- Pago con TARJETA y AGENDA DE APARTADOS (abonos, saldo, 10 días hábiles).
--
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Es seguro ejecutarlo más de una vez y NO borra ningún dato existente.
-- Requisito: haber ejecutado antes supabase-schema.sql y supabase-migracion-v2.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) TARJETA como método de pago en ventas, facturas y cierres de caja
--    (banco sigue siendo solo para Transferencia; la referencia puede ser
--    el N.º de transferencia o la autorización de la tarjeta).
-- ---------------------------------------------------------------------
alter table public.ventas drop constraint if exists ventas_metodo_pago_chk;
alter table public.ventas add constraint ventas_metodo_pago_chk
  check (metodo_pago is null or metodo_pago in ('Efectivo','Transferencia','Tarjeta'));

alter table public.ventas drop constraint if exists ventas_referencia_chk;
alter table public.ventas add constraint ventas_referencia_chk
  check (referencia_pago is null
         or (coalesce(metodo_pago,'') in ('Transferencia','Tarjeta')
             and char_length(referencia_pago) between 1 and 40));

alter table public.facturas drop constraint if exists facturas_metodo_pago_check;
alter table public.facturas add constraint facturas_metodo_pago_check
  check (metodo_pago is null or metodo_pago in ('Efectivo','Transferencia','Tarjeta'));

alter table public.cierres_caja add column if not exists tarjeta_total numeric(12,2) not null default 0 check (tarjeta_total >= 0);
alter table public.cierres_caja add column if not exists tarjeta_n     integer       not null default 0 check (tarjeta_n >= 0);
alter table public.cierres_caja drop constraint if exists cierres_total_chk;
alter table public.cierres_caja add constraint cierres_total_chk
  check (total_vendido = efectivo_ventas + transferencias_total + tarjeta_total + sin_dato_total);

-- ---------------------------------------------------------------------
-- 2) APARTADOS
--    · apartados        : el pedido (cliente, total, fecha y fecha límite)
--    · apartado_items   : productos apartados (su inventario se reserva)
--    · apartado_abonos  : cada pago del cliente (método, banco, referencia)
--    Lo abonado y lo que debe se calculan sumando los abonos.
-- ---------------------------------------------------------------------
create table if not exists public.apartados (
  id               uuid primary key default gen_random_uuid(),
  cliente_nombre   text not null,
  cliente_telefono text not null,
  fecha            date not null,
  fecha_limite     date not null,
  total            numeric(12,2) not null check (total > 0),
  estado           text not null default 'activo' check (estado in ('activo','completado','perdido','cancelado')),
  stock_devuelto   boolean not null default false,
  venta_id         uuid references public.ventas(id) on delete set null,
  nota             text check (nota is null or char_length(nota) <= 200),
  created_at       timestamptz not null default now(),
  constraint apartados_limite_chk check (fecha_limite >= fecha)
);
create index if not exists apartados_estado_idx on public.apartados (estado, fecha_limite);
create index if not exists apartados_tel_idx    on public.apartados (cliente_telefono);

create table if not exists public.apartado_items (
  id               uuid primary key default gen_random_uuid(),
  apartado_id      uuid not null references public.apartados(id) on delete cascade,
  producto_nombre  text not null,
  producto_imagen  text,
  precio           numeric(12,2) not null check (precio >= 0),
  cantidad         integer not null check (cantidad > 0),
  subtotal         numeric(12,2) not null check (subtotal >= 0),
  descontado       boolean not null default false,
  categoria        text check (categoria is null or categoria in ('Autos','Control Remoto','Motocicletas','Rastras','Otros'))
);
create index if not exists apartado_items_idx on public.apartado_items (apartado_id);

create table if not exists public.apartado_abonos (
  id               uuid primary key default gen_random_uuid(),
  apartado_id      uuid not null references public.apartados(id) on delete cascade,
  fecha            date not null,
  monto            numeric(12,2) not null check (monto > 0),
  metodo_pago      text not null check (metodo_pago in ('Efectivo','Transferencia','Tarjeta')),
  banco            text,
  referencia_pago  text,
  created_at       timestamptz not null default now(),
  constraint abonos_banco_chk check (
    (metodo_pago = 'Transferencia' and coalesce(banco in ('BAC','OCCIDENTE','BAMPAIS','ATLÁNTIDA'), false))
    or (metodo_pago <> 'Transferencia' and banco is null)),
  constraint abonos_ref_chk check (
    referencia_pago is null
    or (metodo_pago in ('Transferencia','Tarjeta') and char_length(referencia_pago) between 1 and 40))
);
create index if not exists apartado_abonos_idx on public.apartado_abonos (apartado_id);
create index if not exists apartado_abonos_fecha_idx on public.apartado_abonos (fecha);

-- Un abono nunca puede pasar de lo que falta por pagar, ni entrar a un apartado cerrado.
create or replace function public.apartado_abono_valida()
returns trigger language plpgsql as $$
declare a public.apartados%rowtype; pagado numeric;
begin
  select * into a from public.apartados where id = new.apartado_id for update;
  if not found then raise exception 'El apartado no existe.'; end if;
  if a.estado <> 'activo' then raise exception 'El apartado no está activo.'; end if;
  select coalesce(sum(monto), 0) into pagado from public.apartado_abonos where apartado_id = new.apartado_id;
  if pagado + new.monto > a.total then raise exception 'El abono es mayor que el saldo pendiente.'; end if;
  return new;
end $$;

drop trigger if exists trg_apartado_abono_valida on public.apartado_abonos;
create trigger trg_apartado_abono_valida
  before insert on public.apartado_abonos
  for each row execute function public.apartado_abono_valida();

-- Del apartado solo puede cambiar el estado (y la marca de inventario devuelto).
create or replace function public.apartados_solo_estado()
returns trigger language plpgsql as $$
begin
  if (new.cliente_nombre, new.cliente_telefono, new.fecha, new.fecha_limite, new.total)
     is distinct from
     (old.cliente_nombre, old.cliente_telefono, old.fecha, old.fecha_limite, old.total)
  then
    raise exception 'Los datos del apartado no se pueden modificar.';
  end if;
  if old.estado <> 'activo' and new.estado is distinct from old.estado then
    raise exception 'Este apartado ya está cerrado.';
  end if;
  return new;
end $$;

drop trigger if exists trg_apartados_solo_estado on public.apartados;
create trigger trg_apartados_solo_estado
  before update on public.apartados
  for each row execute function public.apartados_solo_estado();

-- ---------------------------------------------------------------------
-- 3) SEGURIDAD: solo usuarios con sesión (authenticated). anon = nada.
--    Nada se borra desde el panel; los abonos e items no se editan.
-- ---------------------------------------------------------------------
alter table public.apartados       enable row level security;
alter table public.apartado_items  enable row level security;
alter table public.apartado_abonos enable row level security;

drop policy if exists "admin apartados select"       on public.apartados;
drop policy if exists "admin apartados insert"       on public.apartados;
drop policy if exists "admin apartados update"       on public.apartados;
drop policy if exists "admin apartado_items select"  on public.apartado_items;
drop policy if exists "admin apartado_items insert"  on public.apartado_items;
drop policy if exists "admin apartado_abonos select" on public.apartado_abonos;
drop policy if exists "admin apartado_abonos insert" on public.apartado_abonos;

create policy "admin apartados select"       on public.apartados       for select to authenticated using (true);
create policy "admin apartados insert"       on public.apartados       for insert to authenticated with check (true);
create policy "admin apartados update"       on public.apartados       for update to authenticated using (true) with check (true);
create policy "admin apartado_items select"  on public.apartado_items  for select to authenticated using (true);
create policy "admin apartado_items insert"  on public.apartado_items  for insert to authenticated with check (true);
create policy "admin apartado_abonos select" on public.apartado_abonos for select to authenticated using (true);
create policy "admin apartado_abonos insert" on public.apartado_abonos for insert to authenticated with check (true);

revoke all on public.apartados, public.apartado_items, public.apartado_abonos from anon;
revoke delete, truncate on public.apartados from authenticated;
revoke update, delete, truncate on public.apartado_items, public.apartado_abonos from authenticated;

-- Avisa a la API de Supabase que hay columnas/tablas nuevas.
notify pgrst, 'reload schema';
