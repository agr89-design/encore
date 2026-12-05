-- Fase 3 · Proxy de setlist.fm: límite de peticiones, crear_concierto, festivales sin días y próximo por fecha.
--
-- - limite_peticiones: contador por usuario (ventana fija) del proxy de setlist.fm. RLS activado y sin
--   políticas: el cliente no la lee ni la escribe; solo la toca consumir_limite (security definer).
-- - conciertos.estado deja de guardar «proximo»: un concierto es próximo si su fecha es de hoy en adelante.
-- - conciertos.setlistfm_url: enlace a la página del setlist (atribución a setlist.fm).
-- - Índice único de artista y fecha por cuenta: el mismo concierto no se apunta dos veces.
-- - festivales.anio: un festival puede apuntarse solo con el año, sin días de inicio y fin.
-- - crear_concierto: crea en una sola transacción el concierto, sus acompañantes y su setlist.
--   Es security invoker con search_path vacío: manda RLS y los checks de las tablas validan los datos.

-- ── Límite de peticiones ──

create table public.limite_peticiones (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  ventana_inicio  timestamptz not null,
  cuenta          integer not null
);

comment on table public.limite_peticiones is 'Contador del proxy de setlist.fm. Sin acceso desde el cliente.';

alter table public.limite_peticiones enable row level security;
revoke all on public.limite_peticiones from anon, authenticated;

-- Suma una petición al usuario del JWT y devuelve si sigue dentro del límite (ventana fija).
-- Límite y ventana son constantes: si los eligiera quien llama, podría reiniciar su ventana y saltarse el límite.
create or replace function public.consumir_limite()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite           constant integer := 30;
  v_ventana_segundos constant integer := 60;
  v_uid    uuid := auth.uid();
  v_ahora  timestamptz := now();
  v_cuenta integer;
begin
  if v_uid is null then
    return false;
  end if;

  insert into public.limite_peticiones as l (user_id, ventana_inicio, cuenta)
  values (v_uid, v_ahora, 1)
  on conflict (user_id) do update
    set cuenta = case
                   when l.ventana_inicio < v_ahora - make_interval(secs => v_ventana_segundos) then 1
                   else l.cuenta + 1
                 end,
        ventana_inicio = case
                   when l.ventana_inicio < v_ahora - make_interval(secs => v_ventana_segundos) then v_ahora
                   else l.ventana_inicio
                 end
  returning cuenta into v_cuenta;

  return v_cuenta <= v_limite;
end;
$$;

revoke all on function public.consumir_limite() from public, anon, authenticated;
grant execute on function public.consumir_limite() to authenticated;

-- ── Conciertos: próximo por fecha y enlace a setlist.fm ──

update public.conciertos set estado = 'asistido' where estado = 'proximo';

alter table public.conciertos drop constraint conciertos_estado_check;
alter table public.conciertos
  add constraint conciertos_estado_check check (estado in ('asistido', 'no_asistido'));

comment on column public.conciertos.estado is 'próximo se calcula: fecha >= hoy';

alter table public.conciertos
  add column setlistfm_url text
    check (char_length(setlistfm_url) <= 300 and setlistfm_url ~ '^https://www\.setlist\.fm/');

-- Un concierto por artista y día en cada cuenta (sin mayúsculas ni espacios de los extremos).
-- Índice único, no comprobación previa: vale para cualquier camino (crear_concierto, insert, update)
-- y no deja colarse a dos peticiones simultáneas. El duplicado da 23505, como el de setlistfm_id.
create unique index conciertos_user_fecha_artista_key
  on public.conciertos (user_id, fecha, lower(btrim(artista)));

-- ── Festivales: año obligatorio, días opcionales ──

alter table public.festivales add column anio smallint;
update public.festivales set anio = extract(year from inicio);
alter table public.festivales alter column anio set not null;
alter table public.festivales
  add constraint festivales_anio_check check (anio between 1950 and 2100);

alter table public.festivales
  alter column inicio drop not null,
  alter column fin drop not null;

-- O los dos días o ninguno; si hay días, son del año del festival.
alter table public.festivales
  add constraint festivales_dias_check check ((inicio is null) = (fin is null));
alter table public.festivales
  add constraint festivales_anio_inicio_check check (inicio is null or extract(year from inicio) = anio);

-- ── Crear un concierto con sus acompañantes y su setlist ──

-- p_concierto: {artista, fecha, sala, ciudad, pais, setlistfm_id, setlistfm_url, artista_mbid};
--   todo menos artista y fecha puede faltar o ser null.
-- p_acompanantes: nombres; los que ya existen (sin mayúsculas ni espacios de los extremos) se reutilizan.
-- p_canciones: [{titulo, en_encore}]; la posición es el orden del array, empezando en 1.
create or replace function public.crear_concierto(p_concierto jsonb, p_acompanantes text[], p_canciones jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid           uuid := auth.uid();
  v_id            uuid;
  v_artista       text;
  v_fecha         date;
  v_setlistfm_id  text;
  v_canciones     jsonb := coalesce(p_canciones, '[]'::jsonb);
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión.' using errcode = '28000';
  end if;
  if jsonb_typeof(p_concierto) is distinct from 'object' then
    raise exception 'El concierto no es válido.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_acompanantes), 0) > 30 then
    raise exception 'Como mucho 30 acompañantes por concierto.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_canciones) <> 'array' then
    raise exception 'El setlist no es válido.' using errcode = '22023';
  end if;
  if jsonb_array_length(v_canciones) > 150 then
    raise exception 'Como mucho 150 canciones por concierto.' using errcode = '22023';
  end if;

  v_artista      := p_concierto ->> 'artista';
  v_fecha        := (p_concierto ->> 'fecha')::date;
  v_setlistfm_id := p_concierto ->> 'setlistfm_id';

  -- Los duplicados (mismo setlistfm_id, o mismo artista el mismo día) los rechazan las únicas con 23505.
  insert into public.conciertos
    (artista, fecha, sala, ciudad, pais, setlistfm_id, setlistfm_url, artista_mbid, emparejado)
  values (
    v_artista,
    v_fecha,
    p_concierto ->> 'sala',
    p_concierto ->> 'ciudad',
    p_concierto ->> 'pais',
    v_setlistfm_id,
    p_concierto ->> 'setlistfm_url',
    p_concierto ->> 'artista_mbid',
    case when v_setlistfm_id is not null then 'si' else 'no' end
  )
  returning id into v_id;

  -- Acompañantes: crea los que faltan (uno por nombre) y enlaza a todos.
  insert into public.acompanantes (nombre)
  select distinct on (lower(btrim(u.nombre))) btrim(u.nombre)
    from unnest(p_acompanantes) as u(nombre)
   where u.nombre is not null and btrim(u.nombre) <> ''
  on conflict (user_id, nombre_clave) do nothing;

  insert into public.concierto_acompanantes (concierto_id, acompanante_id)
  select v_id, a.id
    from public.acompanantes a
   where a.user_id = v_uid
     and a.nombre_clave in (
       select lower(btrim(u.nombre)) from unnest(p_acompanantes) as u(nombre) where u.nombre is not null
     );

  -- Setlist en el orden del array.
  insert into public.canciones (concierto_id, posicion, titulo, en_encore)
  select v_id,
         s.posicion::smallint,
         s.cancion ->> 'titulo',
         coalesce((s.cancion ->> 'en_encore')::boolean, false)
    from jsonb_array_elements(v_canciones) with ordinality as s(cancion, posicion);

  return v_id;
end;
$$;

revoke all on function public.crear_concierto(jsonb, text[], jsonb) from public, anon, authenticated;
grant execute on function public.crear_concierto(jsonb, text[], jsonb) to authenticated;
