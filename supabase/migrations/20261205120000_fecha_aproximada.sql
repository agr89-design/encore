-- Fase 3 · Fecha aproximada: un concierto puede apuntarse solo con el mes o el año.
--
-- - conciertos.fecha_precision: 'dia' (fecha exacta), 'mes' o 'anio'. La fecha sigue siendo obligatoria:
--   en 'mes' es el día 1 del mes y en 'anio' es el 1 de enero, y un check lo exige (así ordenar por fecha sigue valiendo).
-- - Índice único de artista y fecha por cuenta: pasa a ser parcial y solo vale para fechas exactas.
--   Con una fecha aproximada sí puede haber varios conciertos del mismo artista (dos veces en 2019 sin saber el día).
-- - crear_concierto: lee fecha_precision (si falta, 'dia') y rechaza una fecha aproximada futura.
--   El resto de la función no cambia respecto a 20261205110000_fase_3_setlistfm.sql.

-- ── Conciertos: precisión de la fecha ──

-- Los conciertos que ya hay quedan como 'dia': su fecha era exacta.
alter table public.conciertos
  add column fecha_precision text not null default 'dia'
    constraint conciertos_fecha_precision_valor_check check (fecha_precision in ('dia', 'mes', 'anio'));

comment on column public.conciertos.fecha_precision is 'dia: fecha exacta; mes: día 1 del mes; anio: 1 de enero';

alter table public.conciertos
  add constraint conciertos_fecha_precision_check check (
    fecha_precision = 'dia'
    or (fecha_precision = 'mes' and extract(day from fecha) = 1)
    or (fecha_precision = 'anio' and extract(day from fecha) = 1 and extract(month from fecha) = 1)
  );

-- Mismo nombre y columnas que antes, pero solo para fechas exactas: el duplicado sigue dando 23505.
drop index public.conciertos_user_fecha_artista_key;
create unique index conciertos_user_fecha_artista_key
  on public.conciertos (user_id, fecha, lower(btrim(artista)))
  where fecha_precision = 'dia';

-- ── Crear un concierto con sus acompañantes y su setlist ──

-- p_concierto: {artista, fecha, fecha_precision, sala, ciudad, pais, setlistfm_id, setlistfm_url, artista_mbid};
--   todo menos artista y fecha puede faltar o ser null; sin fecha_precision es 'dia'.
--   Un valor que no sea dia, mes o anio lo rechaza el check de la tabla.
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
  v_precision     text;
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
  v_precision    := coalesce(p_concierto ->> 'fecha_precision', 'dia');
  v_setlistfm_id := p_concierto ->> 'setlistfm_id';

  -- Una fecha aproximada es de algo que ya pasó: lo que aún no ha llegado se apunta con su día exacto.
  if v_precision in ('mes', 'anio') and v_fecha > current_date then
    raise exception 'Una fecha aproximada no puede ser futura.' using errcode = '22023';
  end if;

  -- Los duplicados (mismo setlistfm_id, o mismo artista el mismo día) los rechazan las únicas con 23505.
  insert into public.conciertos
    (artista, fecha, fecha_precision, sala, ciudad, pais, setlistfm_id, setlistfm_url, artista_mbid, emparejado)
  values (
    v_artista,
    v_fecha,
    v_precision,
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
