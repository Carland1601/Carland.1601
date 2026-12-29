-- =====================================================================
-- CARLAND 1601 · MIGRACIÓN v9 · RESEÑAS REALES DE CLIENTES (con fotos)
--
--  · Los clientes envían su reseña desde la tienda (nombre, estrellas,
--    comentario y hasta 3 fotos). Queda "pendiente": NO se ve hasta que
--    tú la apruebas en el panel > ⭐ Reseñas.
--  · El teléfono (opcional) es PRIVADO: solo lo ves tú, para comprobar la
--    compra y marcar la reseña como "Compra verificada".
--  · Las fotos se guardan en un bucket público "resenas" (JPG, máx. 1 MB).
--
-- Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Es seguro ejecutarlo varias veces y NO toca ventas ni clientes.
-- =====================================================================

-- 1) Tabla
create table if not exists public.resenas (
  id              bigint generated always as identity primary key,
  producto_key    text        not null,          -- foto de portada del producto
  producto_nombre text        not null,
  nombre          text        not null,
  ciudad          text,
  estrellas       int         not null,
  comentario      text        not null,
  fotos           text[]      not null default '{}',
  telefono        text,                           -- privado
  estado          text        not null default 'pendiente',
  verificada      boolean     not null default false,
  origen          text        not null default 'cliente',
  created_at      timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'resenas_estrellas_chk') then
    alter table public.resenas add constraint resenas_estrellas_chk check (estrellas between 1 and 5);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'resenas_estado_chk') then
    alter table public.resenas add constraint resenas_estado_chk check (estado in ('pendiente','aprobada','rechazada'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'resenas_origen_chk') then
    alter table public.resenas add constraint resenas_origen_chk check (origen in ('cliente','admin'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'resenas_fotos_chk') then
    alter table public.resenas add constraint resenas_fotos_chk check (coalesce(array_length(fotos,1),0) <= 3);
  end if;
end $$;

create index if not exists resenas_producto_idx on public.resenas (producto_key, estado);
create index if not exists resenas_estado_idx   on public.resenas (estado, created_at desc);

-- 2) Seguridad: nadie anónimo lee ni escribe la tabla directamente
alter table public.resenas enable row level security;
drop policy if exists resenas_admin_all on public.resenas;
create policy resenas_admin_all on public.resenas
  for all to authenticated using (true) with check (true);

-- 3) Vista pública: SOLO aprobadas y SIN teléfono
create or replace view public.resenas_publicas as
  select id, producto_key, producto_nombre, nombre, ciudad, estrellas, comentario,
         fotos, verificada, created_at
  from public.resenas
  where estado = 'aprobada';
grant select on public.resenas_publicas to anon, authenticated;

-- 4) Función para enviar una reseña (siempre queda pendiente)
create or replace function public.enviar_resena(
  p_producto_key text, p_producto_nombre text, p_nombre text, p_ciudad text,
  p_estrellas int, p_comentario text, p_fotos text[], p_telefono text, p_web text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  f text; n int;
begin
  if coalesce(p_web,'') <> '' then return; end if;             -- trampa para robots: se ignora en silencio
  p_producto_key    := left(btrim(coalesce(p_producto_key,'')), 300);
  p_producto_nombre := left(btrim(coalesce(p_producto_nombre,'')), 160);
  p_nombre          := left(btrim(coalesce(p_nombre,'')), 60);
  p_ciudad          := nullif(left(btrim(coalesce(p_ciudad,'')), 60), '');
  p_comentario      := left(btrim(coalesce(p_comentario,'')), 800);
  p_telefono        := nullif(left(regexp_replace(coalesce(p_telefono,''), '[^0-9+]', '', 'g'), 20), '');
  p_fotos           := coalesce(p_fotos, '{}');
  if p_producto_key = '' or p_producto_nombre = '' then raise exception 'Producto inválido'; end if;
  if length(p_nombre) < 2 then raise exception 'Escribe tu nombre'; end if;
  if p_estrellas is null or p_estrellas < 1 or p_estrellas > 5 then raise exception 'Elige de 1 a 5 estrellas'; end if;
  if length(p_comentario) < 10 then raise exception 'Cuéntanos un poco más (mínimo 10 letras)'; end if;
  if coalesce(array_length(p_fotos,1),0) > 3 then raise exception 'Máximo 3 fotos'; end if;
  foreach f in array p_fotos loop
    if f !~ '^https://[a-z0-9.-]+/storage/v1/object/public/resenas/[A-Za-z0-9/_.-]+$' then
      raise exception 'Foto inválida';
    end if;
  end loop;
  -- freno anti-spam: pocas reseñas por hora con el mismo nombre/teléfono
  select count(*) into n from public.resenas
   where created_at > now() - interval '1 hour'
     and (lower(nombre) = lower(p_nombre) or (p_telefono is not null and telefono = p_telefono));
  if n >= 3 then raise exception 'Ya enviaste varias reseñas. Intenta más tarde.'; end if;
  select count(*) into n from public.resenas where estado = 'pendiente';
  if n >= 300 then raise exception 'Reseñas temporalmente cerradas'; end if;
  insert into public.resenas (producto_key, producto_nombre, nombre, ciudad, estrellas, comentario, fotos, telefono, estado, verificada, origen)
  values (p_producto_key, p_producto_nombre, p_nombre, p_ciudad, p_estrellas, p_comentario, p_fotos, p_telefono, 'pendiente', false, 'cliente');
end $$;
revoke all on function public.enviar_resena(text,text,text,text,int,text,text[],text,text) from public;
grant execute on function public.enviar_resena(text,text,text,text,int,text,text[],text,text) to anon, authenticated;

-- 5) Bucket de fotos (público para leer, solo JPG, máx. 1 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resenas', 'resenas', true, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

drop policy if exists resenas_fotos_subir on storage.objects;
create policy resenas_fotos_subir on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'resenas');
drop policy if exists resenas_fotos_borrar on storage.objects;
create policy resenas_fotos_borrar on storage.objects
  for delete to authenticated using (bucket_id = 'resenas');
drop policy if exists resenas_fotos_ver on storage.objects;
create policy resenas_fotos_ver on storage.objects
  for select to anon, authenticated using (bucket_id = 'resenas');
