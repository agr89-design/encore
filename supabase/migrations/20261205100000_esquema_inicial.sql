-- Fase 2 · Esquema inicial de Encore con RLS.
--
-- Crea festivales, conciertos, acompañantes, sus enlaces (concierto ↔ acompañante y festival ↔ acompañante)
-- y las canciones del setlist de cada concierto.
--
-- Principio: cada fila pertenece a un usuario (auth.uid()) y solo ese usuario puede verla o tocarla.
-- - RLS en todas las tablas; nada para anon; authenticated solo con select/insert/update/delete.
-- - Las claves foráneas se comprueban sin RLS, así que todas son compuestas (id, user_id): nadie puede
--   enlazar sus filas con filas de otra cuenta aunque conozca sus id.
-- - Checks de longitud y rango, y topes de filas por trigger, porque el texto llega de fuera (nota de Google,
--   formularios) y es entrada no confiable.
-- - Las funciones son security invoker con search_path vacío: cuentan solo lo que el usuario ya ve.

-- ── Funciones comunes ──

-- updated_at automático
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Tope de filas por cuenta. TG_ARGV[0]: máximo de filas de ese usuario en la tabla del trigger.
create or replace function public.tope_por_cuenta()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  maximo integer := TG_ARGV[0]::integer;
  total  bigint;
begin
  execute format('select count(*) from %I.%I where user_id = $1', TG_TABLE_SCHEMA, TG_TABLE_NAME)
    into total
    using new.user_id;
  if total >= maximo then
    raise exception 'Has llegado al máximo de % filas en %.', maximo, TG_TABLE_NAME;
  end if;
  return new;
end;
$$;

-- Tope de filas por padre. TG_ARGV[0]: columna del padre (p. ej. concierto_id); TG_ARGV[1]: máximo.
create or replace function public.tope_por_padre()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  columna text    := TG_ARGV[0];
  maximo  integer := TG_ARGV[1]::integer;
  total   bigint;
begin
  execute format('select count(*) from %I.%I where %I = ($1).%I', TG_TABLE_SCHEMA, TG_TABLE_NAME, columna, columna)
    into total
    using new;
  if total >= maximo then
    raise exception 'Has llegado al máximo de % filas en % por cada %.', maximo, TG_TABLE_NAME, columna;
  end if;
  return new;
end;
$$;

revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.tope_por_cuenta() from public, anon, authenticated;
revoke all on function public.tope_por_padre() from public, anon, authenticated;

-- ── Festivales ──

create table public.festivales (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre      text not null check (char_length(nombre) <= 200 and btrim(nombre) <> ''),
  ciudad      text check (char_length(ciudad) <= 120),
  inicio      date not null check (inicio between date '1950-01-01' and date '2100-12-31'),
  fin         date not null check (fin between date '1950-01-01' and date '2100-12-31'),
  valoracion  numeric(2,1) check (valoracion is null or (valoracion between 0.5 and 5 and valoracion * 2 = trunc(valoracion * 2))),
  nota        text check (char_length(nota) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (fin >= inicio),
  check (fin - inicio <= 14),
  unique (id, user_id)
);

comment on table public.festivales is 'Festivales de cada usuario; contienen conciertos. RLS: solo el dueño.';

-- Índices de claves foráneas: cada FK tiene un índice que empieza por sus columnas
-- (borrados en cascada y aviso «unindexed foreign keys» de Supabase).
create index festivales_user_idx on public.festivales (user_id);

-- ── Conciertos ──

create table public.conciertos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  artista       text not null check (char_length(artista) <= 200 and btrim(artista) <> ''),
  fecha         date not null check (fecha between date '1950-01-01' and date '2100-12-31'),
  sala          text check (char_length(sala) <= 200),
  ciudad        text check (char_length(ciudad) <= 120),
  pais          text check (char_length(pais) <= 80),
  estado        text not null default 'asistido' check (estado in ('asistido', 'proximo', 'no_asistido')),
  valoracion    numeric(2,1) check (valoracion is null or (valoracion between 0.5 and 5 and valoracion * 2 = trunc(valoracion * 2))),
  favorito      boolean not null default false,
  nota          text check (char_length(nota) <= 2000),
  festival_id   uuid,
  setlistfm_id  text check (setlistfm_id ~ '^[0-9a-f]{4,16}$'),
  -- Id de MusicBrainz del artista, si setlist.fm lo empareja.
  artista_mbid  text check (artista_mbid ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  emparejado    text not null default 'no' check (emparejado in ('si', 'no', 'revisar')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, setlistfm_id),
  -- Borrar el festival deja el concierto suelto (solo festival_id a nulo; user_id no se toca).
  foreign key (festival_id, user_id) references public.festivales (id, user_id) on delete set null (festival_id)
);

comment on table public.conciertos is 'Conciertos de cada usuario (vistos, próximos y no asistidos). RLS: solo el dueño.';

-- También cubre la FK de user_id.
create index conciertos_user_fecha_idx on public.conciertos (user_id, fecha desc);
create index conciertos_festival_idx on public.conciertos (festival_id, user_id);

-- ── Acompañantes ──

create table public.acompanantes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre      text not null check (char_length(nombre) <= 80 and btrim(nombre) <> ''),
  -- Nombre sin mayúsculas ni espacios de los extremos; columna real para que el upsert pueda usarla.
  nombre_clave text generated always as (lower(btrim(nombre))) stored,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  -- Una persona por nombre y cuenta. También cubre la FK de user_id.
  unique (user_id, nombre_clave)
);

comment on table public.acompanantes is 'Personas con las que va cada usuario (solo nombre). RLS: solo el dueño.';

-- ── Enlaces concierto ↔ acompañante ──

create table public.concierto_acompanantes (
  concierto_id    uuid not null,
  acompanante_id  uuid not null,
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (concierto_id, acompanante_id),
  foreign key (concierto_id, user_id) references public.conciertos (id, user_id) on delete cascade,
  foreign key (acompanante_id, user_id) references public.acompanantes (id, user_id) on delete cascade
);

comment on table public.concierto_acompanantes is 'Con quién fue cada usuario a cada concierto. RLS: solo el dueño.';

-- La clave primaria (concierto_id, acompanante_id) no cubre la FK (concierto_id, user_id).
create index concierto_acompanantes_concierto_idx on public.concierto_acompanantes (concierto_id, user_id);
create index concierto_acompanantes_acompanante_idx on public.concierto_acompanantes (acompanante_id, user_id);
create index concierto_acompanantes_user_idx on public.concierto_acompanantes (user_id);

-- ── Enlaces festival ↔ acompañante ──

create table public.festival_acompanantes (
  festival_id     uuid not null,
  acompanante_id  uuid not null,
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (festival_id, acompanante_id),
  foreign key (festival_id, user_id) references public.festivales (id, user_id) on delete cascade,
  foreign key (acompanante_id, user_id) references public.acompanantes (id, user_id) on delete cascade
);

comment on table public.festival_acompanantes is 'Con quién fue cada usuario a cada festival. RLS: solo el dueño.';

-- La clave primaria (festival_id, acompanante_id) no cubre la FK (festival_id, user_id).
create index festival_acompanantes_festival_idx on public.festival_acompanantes (festival_id, user_id);
create index festival_acompanantes_acompanante_idx on public.festival_acompanantes (acompanante_id, user_id);
create index festival_acompanantes_user_idx on public.festival_acompanantes (user_id);

-- ── Canciones (setlist) ──

create table public.canciones (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  concierto_id  uuid not null,
  posicion      smallint not null check (posicion between 1 and 150),
  titulo        text not null check (char_length(titulo) <= 300 and btrim(titulo) <> ''),
  en_encore     boolean not null default false,
  favorita      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- Esta restricción crea el índice (concierto_id, posicion) que usa el setlist ordenado.
  unique (concierto_id, posicion),
  foreign key (concierto_id, user_id) references public.conciertos (id, user_id) on delete cascade
);

comment on table public.canciones is 'Setlist de cada concierto, en orden. RLS: solo el dueño.';

-- La única (concierto_id, posicion) no cubre la FK (concierto_id, user_id).
create index canciones_concierto_idx on public.canciones (concierto_id, user_id);
create index canciones_user_idx on public.canciones (user_id);

-- ── RLS, permisos y políticas (iguales en todas las tablas) ──

alter table public.festivales enable row level security;
alter table public.conciertos enable row level security;
alter table public.acompanantes enable row level security;
alter table public.concierto_acompanantes enable row level security;
alter table public.festival_acompanantes enable row level security;
alter table public.canciones enable row level security;

-- Nada para usuarios sin sesión; los usuarios con sesión, solo lo necesario.
revoke all on public.festivales from anon, authenticated;
revoke all on public.conciertos from anon, authenticated;
revoke all on public.acompanantes from anon, authenticated;
revoke all on public.concierto_acompanantes from anon, authenticated;
revoke all on public.festival_acompanantes from anon, authenticated;
revoke all on public.canciones from anon, authenticated;

grant select, insert, update, delete on public.festivales to authenticated;
grant select, insert, update, delete on public.conciertos to authenticated;
grant select, insert, update, delete on public.acompanantes to authenticated;
grant select, insert, update, delete on public.concierto_acompanantes to authenticated;
grant select, insert, update, delete on public.festival_acompanantes to authenticated;
grant select, insert, update, delete on public.canciones to authenticated;

create policy "festivales: solo lo propio" on public.festivales
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "conciertos: solo lo propio" on public.conciertos
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "acompanantes: solo lo propio" on public.acompanantes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "concierto_acompanantes: solo lo propio" on public.concierto_acompanantes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "festival_acompanantes: solo lo propio" on public.festival_acompanantes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "canciones: solo lo propio" on public.canciones
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ── Triggers ──

create trigger festivales_touch before update on public.festivales
  for each row execute function public.touch_updated_at();
create trigger conciertos_touch before update on public.conciertos
  for each row execute function public.touch_updated_at();
create trigger acompanantes_touch before update on public.acompanantes
  for each row execute function public.touch_updated_at();
create trigger canciones_touch before update on public.canciones
  for each row execute function public.touch_updated_at();

-- Topes por cuenta
create trigger conciertos_tope before insert on public.conciertos
  for each row execute function public.tope_por_cuenta('3000');
create trigger festivales_tope before insert on public.festivales
  for each row execute function public.tope_por_cuenta('500');
create trigger acompanantes_tope before insert on public.acompanantes
  for each row execute function public.tope_por_cuenta('500');

-- Topes por padre
create trigger canciones_tope before insert on public.canciones
  for each row execute function public.tope_por_padre('concierto_id', '150');
create trigger concierto_acompanantes_tope before insert on public.concierto_acompanantes
  for each row execute function public.tope_por_padre('concierto_id', '30');
create trigger festival_acompanantes_tope before insert on public.festival_acompanantes
  for each row execute function public.tope_por_padre('festival_id', '30');
