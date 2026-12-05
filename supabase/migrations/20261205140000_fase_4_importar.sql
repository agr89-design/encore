-- Fase 4 · Importar tu nota: límites por uso, claves de línea, pendientes e importar_lote.
--
-- - limite_usos y consumir_limite_de(uso): un contador por usuario, uso y ventana (ventana fija). Cada uso
--   tiene sus límites, constantes dentro de la función: quien llama solo elige el uso de una lista blanca.
--   Con dos ventanas (minuto y día, u hora y día) cuenta en las dos y solo deja pasar si las dos siguen dentro.
--   RLS activado y sin políticas: el cliente no la lee ni la escribe; solo la toca consumir_limite_de.
-- - consumir_limite() pasa a ser consumir_limite_de('busquedas'), para que el proxy de setlist.fm ya
--   desplegado siga funcionando. limite_peticiones se queda sin borrar: ya no la usa nadie; se borra en otra fase.
-- - conciertos.linea_clave y festivales.linea_clave: la clave de la línea de la nota de la que salen.
--   Únicas por cuenta (si hay clave): importar dos veces la misma nota no duplica nada.
-- - Índice único de festival por nombre (sin mayúsculas ni espacios de los extremos) y año en cada cuenta.
--   Si ya hubiera dos festivales iguales, crear el índice falla: se avisa a Ale en vez de borrar nada.
-- - lineas_pendientes: las líneas de la nota que no se han entendido (sin artista, sin fecha, fecha
--   aproximada o dudosas). Desde la app solo se ven, se crean, se borran y se cambia su estado.
-- - importar_lote: guarda en una llamada hasta 50 conciertos, festivales y pendientes. Cada elemento va en
--   su propio bloque: un duplicado (23505) se cuenta como «ya estaba» y no tumba el lote; cualquier otro
--   error sí aborta la llamada entera. Es security invoker con search_path vacío: manda RLS y los checks
--   de las tablas validan los datos.

-- ── Límites por uso ──

create table public.limite_usos (
  user_id           uuid not null references auth.users (id) on delete cascade,
  uso               text not null check (uso in ('busquedas', 'fotos', 'importar', 'ia')),
  ventana_segundos  integer not null check (ventana_segundos > 0),
  ventana_inicio    timestamptz not null,
  cuenta            integer not null,
  -- La clave primaria también cubre la FK de user_id.
  primary key (user_id, uso, ventana_segundos)
);

comment on table public.limite_usos is 'Contadores de los límites por uso (búsquedas, fotos, importar, ia). Sin acceso desde el cliente.';

alter table public.limite_usos enable row level security;
revoke all on public.limite_usos from anon, authenticated;

-- Suma un uso al usuario del JWT en cada una de sus ventanas y devuelve si sigue dentro de todas.
-- Un uso desconocido devuelve false sin contar nada.
-- Límites y ventanas son constantes: si los eligiera quien llama, podría reiniciar su ventana y saltarse el límite.
create or replace function public.consumir_limite_de(p_uso text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_ahora     timestamptz := now();
  v_limites   integer[];
  v_segundos  integer[];
  v_cuenta    integer;
  v_dentro    boolean := true;
begin
  if v_uid is null then
    return false;
  end if;

  case p_uso
    when 'busquedas' then v_limites := array[30];      v_segundos := array[60];         -- 30 por minuto
    when 'fotos'     then v_limites := array[30];      v_segundos := array[60];         -- 30 por minuto
    when 'importar'  then v_limites := array[90, 600]; v_segundos := array[60, 86400];  -- 90 por minuto y 600 por día
    when 'ia'        then v_limites := array[20, 60];  v_segundos := array[3600, 86400]; -- 20 por hora y 60 por día
    else return false;
  end case;

  for i in 1 .. cardinality(v_limites) loop
    insert into public.limite_usos as l (user_id, uso, ventana_segundos, ventana_inicio, cuenta)
    values (v_uid, p_uso, v_segundos[i], v_ahora, 1)
    on conflict (user_id, uso, ventana_segundos) do update
      set cuenta = case
                     when l.ventana_inicio < v_ahora - make_interval(secs => v_segundos[i]) then 1
                     else l.cuenta + 1
                   end,
          ventana_inicio = case
                     when l.ventana_inicio < v_ahora - make_interval(secs => v_segundos[i]) then v_ahora
                     else l.ventana_inicio
                   end
    returning cuenta into v_cuenta;

    if v_cuenta > v_limites[i] then
      v_dentro := false;
    end if;
  end loop;

  return v_dentro;
end;
$$;

revoke all on function public.consumir_limite_de(text) from public, anon, authenticated;
grant execute on function public.consumir_limite_de(text) to authenticated;

-- El proxy de setlist.fm desplegado aún llama a consumir_limite(): ahora es el límite de «busquedas».
create or replace function public.consumir_limite()
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select public.consumir_limite_de('busquedas');
$$;

revoke all on function public.consumir_limite() from public, anon, authenticated;
grant execute on function public.consumir_limite() to authenticated;

-- ── Clave de la línea de la nota ──

alter table public.conciertos
  add column linea_clave text check (char_length(linea_clave) <= 300);
alter table public.festivales
  add column linea_clave text check (char_length(linea_clave) <= 300);

comment on column public.conciertos.linea_clave is 'Clave de la línea de la nota de la que se importó; null si se creó a mano';
comment on column public.festivales.linea_clave is 'Clave de la línea de la nota de la que se importó; null si se creó a mano';

-- Una línea de la nota da como mucho un concierto o un festival por cuenta. El duplicado da 23505.
create unique index conciertos_user_linea_clave_key
  on public.conciertos (user_id, linea_clave)
  where linea_clave is not null;
create unique index festivales_user_linea_clave_key
  on public.festivales (user_id, linea_clave)
  where linea_clave is not null;

-- ── Un festival por nombre y año en cada cuenta ──

-- Como la de artista y día de los conciertos: vale para cualquier camino y el duplicado da 23505.
create unique index festivales_user_nombre_anio_key
  on public.festivales (user_id, lower(btrim(nombre)), anio);

-- ── Líneas pendientes ──

create table public.lineas_pendientes (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  texto            text not null check (char_length(texto) <= 300 and btrim(texto) <> ''),
  linea_clave      text not null check (char_length(linea_clave) <= 300),
  motivo           text not null check (motivo in ('sin_artista', 'sin_fecha', 'fecha_aproximada', 'dudosa')),
  -- Sugerencias para «Añadir»: lo que se ha podido sacar de la línea.
  artista          text check (char_length(artista) <= 200),
  fecha            date check (fecha between date '1950-01-01' and date '2100-12-31'),
  fecha_precision  text check (fecha_precision in ('dia', 'mes', 'anio')),
  estado           text not null default 'pendiente' check (estado in ('pendiente', 'resuelta', 'descartada')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- Una por línea de la nota y cuenta. También cubre la FK de user_id.
  unique (user_id, linea_clave)
);

comment on table public.lineas_pendientes is 'Líneas de la nota que no se han podido importar solas. RLS: solo el dueño.';

alter table public.lineas_pendientes enable row level security;

revoke all on public.lineas_pendientes from anon, authenticated;
-- Se ven, se crean y se borran; de lo que ya está solo cambia el estado (resuelta o descartada).
grant select, insert, delete on public.lineas_pendientes to authenticated;
grant update (estado) on public.lineas_pendientes to authenticated;

create policy "lineas_pendientes: solo lo propio" on public.lineas_pendientes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create trigger lineas_pendientes_touch before update on public.lineas_pendientes
  for each row execute function public.touch_updated_at();
create trigger lineas_pendientes_tope before insert on public.lineas_pendientes
  for each row execute function public.tope_por_cuenta('2000');

-- ── Importar un lote de la nota ──

-- p_items: array de hasta 50 elementos, cada uno con su tipo:
--   'concierto': {linea_clave, artista, fecha, sala, ciudad, pais, setlistfm_id, setlistfm_url, artista_mbid,
--                 estado, emparejado, nota, acompanantes: text[], canciones: [{titulo, en_encore}]}
--                 La fecha es siempre exacta ('dia'). Sin estado es 'asistido'; sin emparejado, 'si' si hay
--                 setlistfm_id y 'no' si no. Acompañantes y canciones, como en crear_concierto.
--   'festival':   {linea_clave, nombre, anio, nota, acompanantes}, sin días.
--   'pendiente':  {linea_clave, texto, motivo, artista, fecha, fecha_precision}.
-- Devuelve {"creados": n, "ya_estaban": n}.
create or replace function public.importar_lote(p_items jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid           uuid := auth.uid();
  v_item          jsonb;
  v_id            uuid;
  v_setlistfm_id  text;
  v_acompanantes  text[];
  v_canciones     jsonb;
  v_creados       integer := 0;
  v_ya_estaban    integer := 0;
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión.' using errcode = '28000';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'El lote no es válido.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Como mucho 50 elementos por lote.' using errcode = '22023';
  end if;

  for v_item in select e.valor from jsonb_array_elements(p_items) as e(valor) loop
    if jsonb_typeof(v_item) is distinct from 'object' then
      raise exception 'Un elemento del lote no es válido.' using errcode = '22023';
    end if;

    -- Acompañantes (conciertos y festivales): un array de nombres; si falta o es null, ninguno.
    if coalesce(jsonb_typeof(v_item -> 'acompanantes'), 'null') not in ('array', 'null') then
      raise exception 'Los acompañantes no son válidos.' using errcode = '22023';
    end if;
    v_acompanantes := case
                        when jsonb_typeof(v_item -> 'acompanantes') = 'array'
                          then array(select jsonb_array_elements_text(v_item -> 'acompanantes'))
                        else '{}'::text[]
                      end;
    if cardinality(v_acompanantes) > 30 then
      raise exception 'Como mucho 30 acompañantes por elemento.' using errcode = '22023';
    end if;

    -- Cada elemento en su propio bloque: si choca con una única (23505), ya estaba y se sigue con el resto.
    begin
      case v_item ->> 'tipo'
        when 'concierto' then
          v_canciones := coalesce(nullif(v_item -> 'canciones', 'null'::jsonb), '[]'::jsonb);
          if jsonb_typeof(v_canciones) <> 'array' then
            raise exception 'El setlist no es válido.' using errcode = '22023';
          end if;
          if jsonb_array_length(v_canciones) > 150 then
            raise exception 'Como mucho 150 canciones por concierto.' using errcode = '22023';
          end if;

          v_setlistfm_id := v_item ->> 'setlistfm_id';

          -- Los duplicados (misma línea, mismo setlistfm_id, o mismo artista el mismo día) dan 23505.
          insert into public.conciertos
            (artista, fecha, fecha_precision, sala, ciudad, pais, setlistfm_id, setlistfm_url, artista_mbid,
             estado, emparejado, nota, linea_clave)
          values (
            v_item ->> 'artista',
            (v_item ->> 'fecha')::date,
            'dia',
            v_item ->> 'sala',
            v_item ->> 'ciudad',
            v_item ->> 'pais',
            v_setlistfm_id,
            v_item ->> 'setlistfm_url',
            v_item ->> 'artista_mbid',
            coalesce(v_item ->> 'estado', 'asistido'),
            coalesce(v_item ->> 'emparejado', case when v_setlistfm_id is not null then 'si' else 'no' end),
            v_item ->> 'nota',
            v_item ->> 'linea_clave'
          )
          returning id into v_id;

          -- Acompañantes: crea los que faltan (uno por nombre) y enlaza a todos.
          insert into public.acompanantes (nombre)
          select distinct on (lower(btrim(u.nombre))) btrim(u.nombre)
            from unnest(v_acompanantes) as u(nombre)
           where u.nombre is not null and btrim(u.nombre) <> ''
          on conflict (user_id, nombre_clave) do nothing;

          insert into public.concierto_acompanantes (concierto_id, acompanante_id)
          select v_id, a.id
            from public.acompanantes a
           where a.user_id = v_uid
             and a.nombre_clave in (
               select lower(btrim(u.nombre)) from unnest(v_acompanantes) as u(nombre) where u.nombre is not null
             );

          -- Setlist en el orden del array.
          insert into public.canciones (concierto_id, posicion, titulo, en_encore)
          select v_id,
                 s.posicion::smallint,
                 s.cancion ->> 'titulo',
                 coalesce((s.cancion ->> 'en_encore')::boolean, false)
            from jsonb_array_elements(v_canciones) with ordinality as s(cancion, posicion);

        when 'festival' then
          -- Los duplicados (misma línea, o mismo nombre el mismo año) dan 23505.
          insert into public.festivales (nombre, anio, nota, linea_clave)
          values (
            v_item ->> 'nombre',
            (v_item ->> 'anio')::smallint,
            v_item ->> 'nota',
            v_item ->> 'linea_clave'
          )
          returning id into v_id;

          insert into public.acompanantes (nombre)
          select distinct on (lower(btrim(u.nombre))) btrim(u.nombre)
            from unnest(v_acompanantes) as u(nombre)
           where u.nombre is not null and btrim(u.nombre) <> ''
          on conflict (user_id, nombre_clave) do nothing;

          insert into public.festival_acompanantes (festival_id, acompanante_id)
          select v_id, a.id
            from public.acompanantes a
           where a.user_id = v_uid
             and a.nombre_clave in (
               select lower(btrim(u.nombre)) from unnest(v_acompanantes) as u(nombre) where u.nombre is not null
             );

        when 'pendiente' then
          -- El duplicado (misma línea) da 23505.
          insert into public.lineas_pendientes (texto, linea_clave, motivo, artista, fecha, fecha_precision)
          values (
            v_item ->> 'texto',
            v_item ->> 'linea_clave',
            v_item ->> 'motivo',
            v_item ->> 'artista',
            (v_item ->> 'fecha')::date,
            v_item ->> 'fecha_precision'
          );

        else
          raise exception 'Tipo de elemento desconocido.' using errcode = '22023';
      end case;

      v_creados := v_creados + 1;
    exception when unique_violation then
      v_ya_estaban := v_ya_estaban + 1;
    end;
  end loop;

  return jsonb_build_object('creados', v_creados, 'ya_estaban', v_ya_estaban);
end;
$$;

revoke all on function public.importar_lote(jsonb) from public, anon, authenticated;
grant execute on function public.importar_lote(jsonb) to authenticated;
