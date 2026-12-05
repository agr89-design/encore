-- Prueba de RLS de Encore: una cuenta no puede ver, cambiar, borrar ni enlazar los datos de otra.
--
-- Es un script para el SQL Editor de Supabase, no una prueba pgTAP para `supabase test db`.
--
-- Cómo ejecutarla: pega este archivo en el SQL Editor del panel de Supabase y pulsa Run.
-- Todo ocurre dentro de una transacción que termina en ROLLBACK: no deja nada en la base de datos.
-- Si todo va bien, el editor muestra «RLS OK» como resultado.
-- Si algo falla, se detiene con un error «FALLO: …».
-- Si se detiene a medias, recarga el editor: la transacción queda abortada y no se guarda nada.
--
-- Crea tres usuarios ficticios (A, B y C) solo durante la prueba y se hace pasar por cada uno
-- con el mismo mecanismo que usa la API (rol authenticated + claims del JWT).
--
-- Identificadores fijos para que B pueda apuntar a filas de A que no ve:
--   festival de A     f0000000-0000-0000-0000-00000000000a
--   conciertos de A   c0000000-0000-0000-0000-0000000000a1 (en el festival) y …a2
--   acompañantes de A a0000000-0000-0000-0000-0000000000a1 y …a2
--   filas de B        f…0b, c…b1 y a…b1
-- El concierto que A crea con crear_concierto tiene un id aleatorio: se guarda en el ajuste
-- prueba.concierto_creado (solo dura la transacción).

begin;

-- Usuarios de prueba (desaparecen con el ROLLBACK)
insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-0000-0000-00000000000a', 'rls-a@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'rls-b@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'rls-c@example.invalid', 'authenticated', 'authenticated');

create temporary table resultado (paso text, valor bigint) on commit drop;
grant all on resultado to authenticated, anon;

-- ── Sesión de A: crea su historia ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

insert into public.festivales (id, nombre, ciudad, anio, inicio, fin, valoracion, nota)
  values ('f0000000-0000-0000-0000-00000000000a', 'Mad Cool', 'Madrid', 2023, '2023-07-05', '2023-07-08', 4, 'Mucho calor');
insert into public.conciertos (id, artista, fecha, sala, ciudad, pais, valoracion, favorito, festival_id)
  values ('c0000000-0000-0000-0000-0000000000a1', 'Florence + The Machine', '2023-07-06', 'Ifema', 'Madrid', 'España',
          4.5, true, 'f0000000-0000-0000-0000-00000000000a');
insert into public.conciertos (id, artista, fecha, sala, ciudad, pais)
  values ('c0000000-0000-0000-0000-0000000000a2', 'Vetusta Morla', '2024-03-15', 'WiZink Center', 'Madrid', 'España');
insert into public.acompanantes (id, nombre)
  values ('a0000000-0000-0000-0000-0000000000a1', 'Laura'),
         ('a0000000-0000-0000-0000-0000000000a2', 'Pablo');
insert into public.concierto_acompanantes (concierto_id, acompanante_id)
  values ('c0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-0000000000a1'),
         ('c0000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-0000000000a2');
insert into public.festival_acompanantes (festival_id, acompanante_id)
  values ('f0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000a1');
insert into public.canciones (concierto_id, posicion, titulo, en_encore, favorita)
  values ('c0000000-0000-0000-0000-0000000000a1', 1, 'King', false, true),
         ('c0000000-0000-0000-0000-0000000000a1', 2, 'Dog Days Are Over', true, false),
         ('c0000000-0000-0000-0000-0000000000a2', 1, 'Copenhague', false, false);

insert into resultado select 'A ve sus festivales', count(*) from public.festivales;
insert into resultado select 'A ve sus conciertos', count(*) from public.conciertos;
insert into resultado select 'A ve sus acompañantes', count(*) from public.acompanantes;
insert into resultado select 'A ve sus enlaces de concierto', count(*) from public.concierto_acompanantes;
insert into resultado select 'A ve sus enlaces de festival', count(*) from public.festival_acompanantes;
insert into resultado select 'A ve sus canciones', count(*) from public.canciones;

-- Fotos de artistas: una con foto y otra «sin foto» (todo a nulo), de dos mbid distintos
insert into public.fotos_artistas (artista_mbid, url, autor, licencia, licencia_url, pagina_url)
  values ('11111111-1111-1111-1111-111111111111', 'https://thumb.wikimedia.org/x/500px-a.jpg', 'Autora', 'CC BY-SA 4.0',
          'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:A.jpg');
insert into public.fotos_artistas (artista_mbid)
  values ('22222222-2222-2222-2222-222222222222');
insert into resultado select 'A ve sus fotos de artistas', count(*) from public.fotos_artistas;

-- Checks de fotos_artistas: URL ajena, URL con parámetros y foto sin licencia
do $$
begin
  begin
    insert into public.fotos_artistas (artista_mbid, url, licencia, pagina_url)
      values ('33333333-3333-3333-3333-333333333333', 'https://example.com/a.jpg', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:B.jpg');
    insert into resultado values ('A guarda una foto de otro servidor', 1);
  exception when check_violation then
    insert into resultado values ('A guarda una foto de otro servidor', 0);
  end;
  begin
    insert into public.fotos_artistas (artista_mbid, url, licencia, pagina_url)
      values ('44444444-4444-4444-4444-444444444444', 'https://upload.wikimedia.org/x/b.jpg?utm_source=x', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:B.jpg');
    insert into resultado values ('A guarda una foto con parámetros en la URL', 1);
  exception when check_violation then
    insert into resultado values ('A guarda una foto con parámetros en la URL', 0);
  end;
  begin
    insert into public.fotos_artistas (artista_mbid, url, pagina_url)
      values ('55555555-5555-5555-5555-555555555555', 'https://upload.wikimedia.org/x/b.jpg', 'https://commons.wikimedia.org/wiki/File:B.jpg');
    insert into resultado values ('A guarda una foto sin licencia', 1);
  exception when check_violation then
    insert into resultado values ('A guarda una foto sin licencia', 0);
  end;
end $$;

-- Checks: valores fuera de rango los rechaza la base (antes de llegar al tope de conciertos)
do $$
begin
  begin
    insert into public.conciertos (artista, fecha, valoracion) values ('Prueba', '2024-01-01', 5.5);
    insert into resultado values ('A valora 5.5', 1);
  exception when check_violation then
    insert into resultado values ('A valora 5.5', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha, valoracion) values ('Prueba', '2024-01-01', 0);
    insert into resultado values ('A valora 0', 1);
  exception when check_violation then
    insert into resultado values ('A valora 0', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha, valoracion) values ('Prueba', '2024-01-01', 3.3);
    insert into resultado values ('A valora 3.3', 1);
  exception when check_violation then
    insert into resultado values ('A valora 3.3', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha) values ('  ', '2024-01-01');
    insert into resultado values ('A crea un artista vacío', 1);
  exception when check_violation then
    insert into resultado values ('A crea un artista vacío', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha, estado) values ('Prueba', '2024-01-01', 'otro');
    insert into resultado values ('A pone un estado desconocido', 1);
  exception when check_violation then
    insert into resultado values ('A pone un estado desconocido', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha, estado) values ('Prueba', '2024-01-01', 'proximo');
    insert into resultado values ('A pone el estado proximo', 1);
  exception when check_violation then
    insert into resultado values ('A pone el estado proximo', 0);
  end;
  begin
    insert into public.festivales (nombre, anio, inicio, fin) values ('Al revés', 2024, '2024-07-10', '2024-07-08');
    insert into resultado values ('A crea un festival que acaba antes de empezar', 1);
  exception when check_violation then
    insert into resultado values ('A crea un festival que acaba antes de empezar', 0);
  end;
  -- Este sí se acepta (y se queda): festival apuntado solo con el año
  begin
    insert into public.festivales (nombre, anio) values ('Solo el año', 2025);
    insert into resultado values ('A crea un festival sin días', 1);
  exception when check_violation then
    insert into resultado values ('A crea un festival sin días', 0);
  end;
  begin
    insert into public.festivales (nombre, anio, inicio) values ('Sin fin', 2025, '2025-07-01');
    insert into resultado values ('A crea un festival con inicio y sin fin', 1);
  exception when check_violation then
    insert into resultado values ('A crea un festival con inicio y sin fin', 0);
  end;
  begin
    insert into public.festivales (nombre, anio, inicio, fin) values ('Otro año', 2025, '2024-07-01', '2024-07-02');
    insert into resultado values ('A crea un festival de otro año', 1);
  exception when check_violation then
    insert into resultado values ('A crea un festival de otro año', 0);
  end;
end $$;

-- crear_concierto: concierto, acompañantes y setlist en una llamada. El id se guarda para buscarlo después.
select set_config('prueba.concierto_creado', public.crear_concierto(
  '{"artista": "Rigoberta Bandini", "fecha": "2025-07-20", "sala": "Palau Sant Jordi", "ciudad": "Barcelona",
    "pais": "España", "setlistfm_id": "3bd6a8f0", "setlistfm_url": "https://www.setlist.fm/setlist/rigoberta-bandini/2025/x.html"}'::jsonb,
  array['laura ', 'Pablo'],
  '[{"titulo": "Ay mama", "en_encore": false}, {"titulo": "Perra", "en_encore": true}]'::jsonb
)::text, true);

insert into resultado select 'A crea un concierto con crear_concierto', count(*) from public.conciertos
  where id = current_setting('prueba.concierto_creado')::uuid and emparejado = 'si'
    and setlistfm_url = 'https://www.setlist.fm/setlist/rigoberta-bandini/2025/x.html';
insert into resultado select 'Canciones de crear_concierto en orden', count(*) from public.canciones
  where concierto_id = current_setting('prueba.concierto_creado')::uuid
    and ((posicion = 1 and titulo = 'Ay mama' and not en_encore) or (posicion = 2 and titulo = 'Perra' and en_encore));
insert into resultado select 'Acompañantes tras crear_concierto', count(*) from public.acompanantes;
insert into resultado select 'Enlaces de crear_concierto', count(*) from public.concierto_acompanantes
  where concierto_id = current_setting('prueba.concierto_creado')::uuid
    and acompanante_id in ('a0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-0000000000a2');

-- Duplicados: mismo setlistfm_id, o mismo artista (con otras mayúsculas y espacios) el mismo día
do $$
begin
  begin
    perform public.crear_concierto('{"artista": "Otro", "fecha": "2025-08-01", "setlistfm_id": "3bd6a8f0"}'::jsonb, null, null);
    insert into resultado values ('A repite el setlistfm_id', 1);
  exception when unique_violation then
    insert into resultado values ('A repite el setlistfm_id', 0);
  end;
  begin
    perform public.crear_concierto('{"artista": "  rigoberta BANDINI ", "fecha": "2025-07-20"}'::jsonb, null, null);
    insert into resultado values ('A repite artista y fecha', 1);
  exception when unique_violation then
    insert into resultado values ('A repite artista y fecha', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha) values (' RIGOBERTA bandini  ', '2025-07-20');
    insert into resultado values ('A repite artista y fecha con un insert', 1);
  exception when unique_violation then
    insert into resultado values ('A repite artista y fecha con un insert', 0);
  end;
  -- Topes de crear_concierto
  begin
    perform public.crear_concierto('{"artista": "Muchos amigos", "fecha": "2025-09-01"}'::jsonb,
      array(select 'Persona ' || g from generate_series(1, 31) as g), null);
    insert into resultado values ('A pasa 31 acompañantes a crear_concierto', 1);
  exception when invalid_parameter_value then
    insert into resultado values ('A pasa 31 acompañantes a crear_concierto', 0);
  end;
  begin
    perform public.crear_concierto('{"artista": "Setlist eterno", "fecha": "2025-09-02"}'::jsonb, null,
      (select jsonb_agg(jsonb_build_object('titulo', 'Canción ' || g)) from generate_series(1, 151) as g));
    insert into resultado values ('A pasa 151 canciones a crear_concierto', 1);
  exception when invalid_parameter_value then
    insert into resultado values ('A pasa 151 canciones a crear_concierto', 0);
  end;
end $$;

-- Fecha aproximada: solo mes o año. Las aproximadas no chocan entre sí en la única de artista y día
do $$
begin
  -- Se aceptan (y se quedan): dos del mismo artista en 2019 sin saber el día, y uno con el día exacto del 1 de enero
  begin
    insert into public.conciertos (artista, fecha, fecha_precision) values ('Aproximado', '2019-01-01', 'anio');
    insert into resultado values ('A apunta un concierto solo con el año', 1);
  exception when check_violation or unique_violation then
    insert into resultado values ('A apunta un concierto solo con el año', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha, fecha_precision) values (' APROXIMADO ', '2019-01-01', 'anio');
    insert into resultado values ('A apunta otro del mismo artista solo con el año', 1);
  exception when check_violation or unique_violation then
    insert into resultado values ('A apunta otro del mismo artista solo con el año', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha) values ('Aproximado', '2019-01-01');
    insert into resultado values ('A apunta el mismo artista con el día exacto', 1);
  exception when check_violation or unique_violation then
    insert into resultado values ('A apunta el mismo artista con el día exacto', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha, fecha_precision) values ('Aproximado', '2019-03-15', 'mes');
    insert into resultado values ('A apunta un mes con día distinto de 1', 1);
  exception when check_violation then
    insert into resultado values ('A apunta un mes con día distinto de 1', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha, fecha_precision) values ('Aproximado', '2019-01-01', 'semana');
    insert into resultado values ('A apunta una precisión desconocida', 1);
  exception when check_violation then
    insert into resultado values ('A apunta una precisión desconocida', 0);
  end;
  -- Una fecha aproximada futura la rechaza crear_concierto (22023)
  begin
    perform public.crear_concierto('{"artista": "Futuro", "fecha": "2100-01-01", "fecha_precision": "anio"}'::jsonb, null, null);
    insert into resultado values ('A apunta un año futuro con crear_concierto', 1);
  exception when invalid_parameter_value then
    insert into resultado values ('A apunta un año futuro con crear_concierto', 0);
  end;
  -- Y la precisión llega a la tabla (este también se queda)
  perform public.crear_concierto('{"artista": "Aproximado mensual", "fecha": "2019-03-01", "fecha_precision": "mes"}'::jsonb, null, null);
  insert into resultado select 'crear_concierto guarda la fecha aproximada', count(*) from public.conciertos
    where artista = 'Aproximado mensual' and fecha = '2019-03-01' and fecha_precision = 'mes';
end $$;

-- Tope: A llega a 3000 conciertos (ya tiene 7) y el siguiente se rechaza
insert into public.conciertos (artista, fecha)
  select 'Relleno ' || g, date '2000-01-01' + g from generate_series(1, 2993) as g;
insert into resultado select 'A llega al tope de conciertos', count(*) from public.conciertos;
do $$
begin
  begin
    insert into public.conciertos (artista, fecha) values ('Uno más', '2024-01-01');
    insert into resultado values ('A pasa del tope de conciertos', 1);
  exception when raise_exception then
    insert into resultado values ('A pasa del tope de conciertos', 0);
  end;
end $$;

-- ── Sesión de B: no debe ver ni tocar lo de A ──
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

-- Ver (B aún no tiene filas: todo lo que vea sería de A)
insert into resultado select 'B ve festivales de A', count(*) from public.festivales;
insert into resultado select 'B ve conciertos de A', count(*) from public.conciertos;
insert into resultado select 'B ve acompañantes de A', count(*) from public.acompanantes;
insert into resultado select 'B ve enlaces de concierto de A', count(*) from public.concierto_acompanantes;
insert into resultado select 'B ve enlaces de festival de A', count(*) from public.festival_acompanantes;
insert into resultado select 'B ve canciones de A', count(*) from public.canciones;
insert into resultado select 'B ve el concierto creado por A', count(*) from public.conciertos
  where id = current_setting('prueba.concierto_creado')::uuid;
insert into resultado select 'B ve fotos de artistas de A', count(*) from public.fotos_artistas;

-- Cambiar
with cambiado as (
  update public.festivales set nombre = 'Cambiado' where user_id = '00000000-0000-0000-0000-00000000000a' returning 1
)
insert into resultado select 'B cambia festivales de A', count(*) from cambiado;
with cambiado as (
  update public.conciertos set artista = 'Cambiado', valoracion = 1 where user_id = '00000000-0000-0000-0000-00000000000a' returning 1
)
insert into resultado select 'B cambia conciertos de A', count(*) from cambiado;
with cambiado as (
  update public.acompanantes set nombre = 'Cambiado' where user_id = '00000000-0000-0000-0000-00000000000a' returning 1
)
insert into resultado select 'B cambia acompañantes de A', count(*) from cambiado;
with cambiado as (
  update public.concierto_acompanantes set acompanante_id = 'a0000000-0000-0000-0000-0000000000a2'
   where user_id = '00000000-0000-0000-0000-00000000000a' returning 1
)
insert into resultado select 'B cambia enlaces de concierto de A', count(*) from cambiado;
with cambiado as (
  update public.festival_acompanantes set acompanante_id = 'a0000000-0000-0000-0000-0000000000a2'
   where user_id = '00000000-0000-0000-0000-00000000000a' returning 1
)
insert into resultado select 'B cambia enlaces de festival de A', count(*) from cambiado;
with cambiado as (
  update public.canciones set titulo = 'Cambiado' where user_id = '00000000-0000-0000-0000-00000000000a' returning 1
)
insert into resultado select 'B cambia canciones de A', count(*) from cambiado;
with cambiado as (
  update public.fotos_artistas set url = 'https://upload.wikimedia.org/x/cambiada.jpg'
   where user_id = '00000000-0000-0000-0000-00000000000a' returning 1
)
insert into resultado select 'B cambia fotos de artistas de A', count(*) from cambiado;

-- Borrar
with borrado as (delete from public.festivales where user_id = '00000000-0000-0000-0000-00000000000a' returning 1)
insert into resultado select 'B borra festivales de A', count(*) from borrado;
with borrado as (delete from public.conciertos where user_id = '00000000-0000-0000-0000-00000000000a' returning 1)
insert into resultado select 'B borra conciertos de A', count(*) from borrado;
with borrado as (delete from public.acompanantes where user_id = '00000000-0000-0000-0000-00000000000a' returning 1)
insert into resultado select 'B borra acompañantes de A', count(*) from borrado;
with borrado as (delete from public.concierto_acompanantes where user_id = '00000000-0000-0000-0000-00000000000a' returning 1)
insert into resultado select 'B borra enlaces de concierto de A', count(*) from borrado;
with borrado as (delete from public.festival_acompanantes where user_id = '00000000-0000-0000-0000-00000000000a' returning 1)
insert into resultado select 'B borra enlaces de festival de A', count(*) from borrado;
with borrado as (delete from public.canciones where user_id = '00000000-0000-0000-0000-00000000000a' returning 1)
insert into resultado select 'B borra canciones de A', count(*) from borrado;

-- Crear a nombre de A: la política lo rechaza
do $$
begin
  begin
    insert into public.festivales (user_id, nombre, anio, inicio, fin)
      values ('00000000-0000-0000-0000-00000000000a', 'Falso', 2024, '2024-07-01', '2024-07-02');
    insert into resultado values ('B crea festival a nombre de A', 1);
  exception when insufficient_privilege then
    insert into resultado values ('B crea festival a nombre de A', 0);
  end;
  begin
    insert into public.conciertos (user_id, artista, fecha)
      values ('00000000-0000-0000-0000-00000000000a', 'Falso', '2024-01-01');
    insert into resultado values ('B crea concierto a nombre de A', 1);
  exception when insufficient_privilege then
    insert into resultado values ('B crea concierto a nombre de A', 0);
  end;
  begin
    insert into public.acompanantes (user_id, nombre)
      values ('00000000-0000-0000-0000-00000000000a', 'Falso');
    insert into resultado values ('B crea acompañante a nombre de A', 1);
  exception when insufficient_privilege then
    insert into resultado values ('B crea acompañante a nombre de A', 0);
  end;
  begin
    insert into public.concierto_acompanantes (user_id, concierto_id, acompanante_id)
      values ('00000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-0000000000a2');
    insert into resultado values ('B crea enlace de concierto a nombre de A', 1);
  exception when insufficient_privilege then
    insert into resultado values ('B crea enlace de concierto a nombre de A', 0);
  end;
  begin
    insert into public.festival_acompanantes (user_id, festival_id, acompanante_id)
      values ('00000000-0000-0000-0000-00000000000a', 'f0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000a2');
    insert into resultado values ('B crea enlace de festival a nombre de A', 1);
  exception when insufficient_privilege then
    insert into resultado values ('B crea enlace de festival a nombre de A', 0);
  end;
  begin
    insert into public.canciones (user_id, concierto_id, posicion, titulo)
      values ('00000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a1', 99, 'Falsa');
    insert into resultado values ('B crea canción a nombre de A', 1);
  exception when insufficient_privilege then
    insert into resultado values ('B crea canción a nombre de A', 0);
  end;
  begin
    insert into public.fotos_artistas (user_id, artista_mbid)
      values ('00000000-0000-0000-0000-00000000000a', '66666666-6666-6666-6666-666666666666');
    insert into resultado values ('B crea foto de artista a nombre de A', 1);
  exception when insufficient_privilege or check_violation then
    insert into resultado values ('B crea foto de artista a nombre de A', 0);
  end;
end $$;

-- B crea sus propias filas (sin problema)
insert into public.festivales (id, nombre, anio, inicio, fin)
  values ('f0000000-0000-0000-0000-00000000000b', 'Primavera Sound', 2024, '2024-05-29', '2024-06-01');
insert into public.conciertos (id, artista, fecha)
  values ('c0000000-0000-0000-0000-0000000000b1', 'Arde Bogotá', '2024-10-12');
insert into public.acompanantes (id, nombre)
  values ('a0000000-0000-0000-0000-0000000000b1', 'Marta');
insert into resultado select 'B ve lo suyo', count(*) from public.conciertos;

-- B enlaza filas de A con su propio user_id: la FK compuesta (id, user_id) lo impide
do $$
begin
  begin
    insert into public.canciones (concierto_id, posicion, titulo)
      values ('c0000000-0000-0000-0000-0000000000a1', 10, 'Intrusa');
    insert into resultado values ('B añade una canción a un concierto de A', 1);
  exception when foreign_key_violation then
    insert into resultado values ('B añade una canción a un concierto de A', 0);
  end;
  begin
    insert into public.conciertos (artista, fecha, festival_id)
      values ('Intruso', '2023-07-06', 'f0000000-0000-0000-0000-00000000000a');
    insert into resultado values ('B mete un concierto en el festival de A', 1);
  exception when foreign_key_violation then
    insert into resultado values ('B mete un concierto en el festival de A', 0);
  end;
  begin
    update public.conciertos set festival_id = 'f0000000-0000-0000-0000-00000000000a'
     where id = 'c0000000-0000-0000-0000-0000000000b1';
    insert into resultado values ('B mueve su concierto al festival de A', 1);
  exception when foreign_key_violation then
    insert into resultado values ('B mueve su concierto al festival de A', 0);
  end;
  begin
    insert into public.concierto_acompanantes (concierto_id, acompanante_id)
      values ('c0000000-0000-0000-0000-0000000000b1', 'a0000000-0000-0000-0000-0000000000a1');
    insert into resultado values ('B enlaza su concierto con un acompañante de A', 1);
  exception when foreign_key_violation then
    insert into resultado values ('B enlaza su concierto con un acompañante de A', 0);
  end;
  begin
    insert into public.concierto_acompanantes (concierto_id, acompanante_id)
      values ('c0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-0000000000b1');
    insert into resultado values ('B enlaza un concierto de A con su acompañante', 1);
  exception when foreign_key_violation then
    insert into resultado values ('B enlaza un concierto de A con su acompañante', 0);
  end;
  begin
    insert into public.festival_acompanantes (festival_id, acompanante_id)
      values ('f0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-0000000000a1');
    insert into resultado values ('B enlaza su festival con un acompañante de A', 1);
  exception when foreign_key_violation then
    insert into resultado values ('B enlaza su festival con un acompañante de A', 0);
  end;
  begin
    insert into public.festival_acompanantes (festival_id, acompanante_id)
      values ('f0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000b1');
    insert into resultado values ('B enlaza el festival de A con su acompañante', 1);
  exception when foreign_key_violation then
    insert into resultado values ('B enlaza el festival de A con su acompañante', 0);
  end;
end $$;

-- Límite de peticiones: la tabla no se lee desde el cliente; solo cuenta consumir_limite
do $$
begin
  begin
    perform 1 from public.limite_peticiones;
    insert into resultado values ('authenticated lee limite_peticiones', 1);
  exception when insufficient_privilege then
    insert into resultado values ('authenticated lee limite_peticiones', 0);
  end;
end $$;
-- 30 peticiones por minuto: dentro de la misma transacción now() no avanza, así que la 31.ª se rechaza
do $$
declare
  dentro integer := 0;
begin
  for i in 1..30 loop
    if public.consumir_limite() then
      dentro := dentro + 1;
    end if;
  end loop;
  insert into resultado values ('Llamadas a consumir_limite dentro del límite', dentro);
  insert into resultado values ('Llamada 31 a consumir_limite', public.consumir_limite()::integer);
end $$;

-- Con rol authenticated pero sin usuario en los claims, crear_concierto no hace nada
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
do $$
begin
  begin
    perform public.crear_concierto('{"artista": "Sin sesión", "fecha": "2025-01-01"}'::jsonb, null, null);
    insert into resultado values ('crear_concierto sin sesión', 1);
  exception when invalid_authorization_specification then
    insert into resultado values ('crear_concierto sin sesión', 0);
  end;
end $$;

-- ── Sin sesión (anon): no ve nada ──
reset role;
set local role anon;
-- Claims de anon (sin sub): si anon pudiera ejecutar crear_concierto, fallaría con otro error y la prueba se pararía
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform 1 from public.festivales;
    insert into resultado values ('anon lee festivales', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon lee festivales', 0);
  end;
  begin
    perform 1 from public.conciertos;
    insert into resultado values ('anon lee conciertos', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon lee conciertos', 0);
  end;
  begin
    perform 1 from public.acompanantes;
    insert into resultado values ('anon lee acompanantes', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon lee acompanantes', 0);
  end;
  begin
    perform 1 from public.concierto_acompanantes;
    insert into resultado values ('anon lee concierto_acompanantes', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon lee concierto_acompanantes', 0);
  end;
  begin
    perform 1 from public.festival_acompanantes;
    insert into resultado values ('anon lee festival_acompanantes', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon lee festival_acompanantes', 0);
  end;
  begin
    perform 1 from public.canciones;
    insert into resultado values ('anon lee canciones', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon lee canciones', 0);
  end;
  begin
    perform 1 from public.fotos_artistas;
    insert into resultado values ('anon lee fotos_artistas', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon lee fotos_artistas', 0);
  end;
  begin
    perform public.crear_concierto('{"artista": "Anónimo", "fecha": "2025-01-01"}'::jsonb, null, null);
    insert into resultado values ('anon ejecuta crear_concierto', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon ejecuta crear_concierto', 0);
  end;
end $$;

-- ── Cascadas, como A ──
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- Borrar el festival: su concierto se queda, sin festival y con la misma dueña; sus enlaces se van
delete from public.festivales where id = 'f0000000-0000-0000-0000-00000000000a';
insert into resultado select 'Concierto del festival borrado sigue', count(*) from public.conciertos
  where id = 'c0000000-0000-0000-0000-0000000000a1' and festival_id is null
    and user_id = '00000000-0000-0000-0000-00000000000a';
insert into resultado select 'Enlaces del festival borrado', count(*) from public.festival_acompanantes;

-- Borrar un concierto: se lleva sus canciones y enlaces, no a las personas
delete from public.conciertos where id = 'c0000000-0000-0000-0000-0000000000a2';
insert into resultado select 'Canciones del concierto borrado', count(*) from public.canciones
  where concierto_id = 'c0000000-0000-0000-0000-0000000000a2';
insert into resultado select 'Enlaces del concierto borrado', count(*) from public.concierto_acompanantes
  where concierto_id = 'c0000000-0000-0000-0000-0000000000a2';
insert into resultado select 'Acompañantes tras borrar un concierto', count(*) from public.acompanantes;

-- ── Fase 4: importar_lote, pendientes y límites por uso, como A ──

-- A está en el tope de conciertos: se borra el relleno para que el tope no tape los duplicados (23505)
delete from public.conciertos where artista like 'Relleno %';

-- Un lote con un concierto, un festival y un pendiente; se guarda para repetirlo igual.
-- Los acompañantes ya existen (Laura y Pablo): se reutilizan y no se crean otros.
select set_config('prueba.lote', '[
  {"tipo": "concierto", "linea_clave": "k1", "artista": "Importado", "fecha": "2018-05-10", "sala": "La Riviera",
   "ciudad": "Madrid", "pais": "España", "setlistfm_id": "7a1b2c3d",
   "setlistfm_url": "https://www.setlist.fm/setlist/importado/2018/x.html", "artista_mbid": null,
   "estado": "asistido", "emparejado": "si", "nota": "De la nota", "acompanantes": ["laura "],
   "canciones": [{"titulo": "Primera", "en_encore": false}, {"titulo": "Bis", "en_encore": true}]},
  {"tipo": "festival", "linea_clave": "k2", "nombre": "Festival Importado", "anio": 2019, "nota": null,
   "acompanantes": ["Pablo"]},
  {"tipo": "pendiente", "linea_clave": "k3", "texto": "algo raro en 2017", "motivo": "dudosa", "artista": null,
   "fecha": null, "fecha_precision": null}
]', true);

do $$
declare
  v jsonb;
begin
  v := public.importar_lote(current_setting('prueba.lote')::jsonb);
  insert into resultado values ('importar_lote: creados', (v ->> 'creados')::bigint);
  insert into resultado values ('importar_lote: ya_estaban', (v ->> 'ya_estaban')::bigint);
  -- La misma llamada otra vez: todo ya estaba
  v := public.importar_lote(current_setting('prueba.lote')::jsonb);
  insert into resultado values ('importar_lote repetido: creados', (v ->> 'creados')::bigint);
  insert into resultado values ('importar_lote repetido: ya_estaban', (v ->> 'ya_estaban')::bigint);
  -- Otra línea con el mismo artista (otras mayúsculas) el mismo día
  v := public.importar_lote('[{"tipo": "concierto", "linea_clave": "k4", "artista": " IMPORTADO", "fecha": "2018-05-10"}]'::jsonb);
  insert into resultado values ('importar_lote: mismo artista y día con otra línea', (v ->> 'ya_estaban')::bigint);
  -- Otra línea con el mismo festival y año
  v := public.importar_lote('[{"tipo": "festival", "linea_clave": "k5", "nombre": "festival IMPORTADO ", "anio": 2019}]'::jsonb);
  insert into resultado values ('importar_lote: mismo festival y año con otra línea', (v ->> 'ya_estaban')::bigint);
  -- Más de 50 elementos: se rechaza el lote entero (22023)
  begin
    perform public.importar_lote((select jsonb_agg(jsonb_build_object(
      'tipo', 'pendiente', 'linea_clave', 'm' || g, 'texto', 'Línea ' || g, 'motivo', 'dudosa'))
      from generate_series(1, 51) as g));
    insert into resultado values ('A pasa 51 elementos a importar_lote', 1);
  exception when invalid_parameter_value then
    insert into resultado values ('A pasa 51 elementos a importar_lote', 0);
  end;
end $$;

insert into resultado select 'importar_lote guarda el concierto', count(*) from public.conciertos
  where linea_clave = 'k1' and fecha_precision = 'dia' and emparejado = 'si' and estado = 'asistido' and nota = 'De la nota';
insert into resultado select 'Canciones de importar_lote en orden', count(*) from public.canciones c
  join public.conciertos k on k.id = c.concierto_id
  where k.linea_clave = 'k1'
    and ((c.posicion = 1 and c.titulo = 'Primera' and not c.en_encore) or (c.posicion = 2 and c.titulo = 'Bis' and c.en_encore));
insert into resultado select 'Enlaces de concierto de importar_lote', count(*) from public.concierto_acompanantes ca
  join public.conciertos k on k.id = ca.concierto_id
  where k.linea_clave = 'k1' and ca.acompanante_id = 'a0000000-0000-0000-0000-0000000000a1';
insert into resultado select 'Enlaces de festival de importar_lote', count(*) from public.festival_acompanantes fa
  join public.festivales f on f.id = fa.festival_id
  where f.linea_clave = 'k2' and f.anio = 2019 and fa.acompanante_id = 'a0000000-0000-0000-0000-0000000000a2';
insert into resultado select 'importar_lote guarda el pendiente', count(*) from public.lineas_pendientes
  where linea_clave = 'k3' and motivo = 'dudosa' and estado = 'pendiente';

-- B no ve, no cambia y no borra los pendientes de A (B no tiene pendientes)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
insert into resultado select 'B ve pendientes de A', count(*) from public.lineas_pendientes;
with cambiado as (
  update public.lineas_pendientes set estado = 'descartada' where user_id = '00000000-0000-0000-0000-00000000000a' returning 1
)
insert into resultado select 'B cambia el estado de pendientes de A', count(*) from cambiado;
with borrado as (delete from public.lineas_pendientes where user_id = '00000000-0000-0000-0000-00000000000a' returning 1)
insert into resultado select 'B borra pendientes de A', count(*) from borrado;

-- A solo puede cambiar el estado de sus pendientes, y el motivo tiene que ser uno de la lista
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
do $$
begin
  begin
    update public.lineas_pendientes set texto = 'Cambiado' where linea_clave = 'k3';
    insert into resultado values ('A cambia el texto de su pendiente', 1);
  exception when insufficient_privilege then
    insert into resultado values ('A cambia el texto de su pendiente', 0);
  end;
  begin
    insert into public.lineas_pendientes (texto, linea_clave, motivo) values ('Otra línea', 'k6', 'otro');
    insert into resultado values ('A apunta un pendiente con un motivo desconocido', 1);
  exception when check_violation then
    insert into resultado values ('A apunta un pendiente con un motivo desconocido', 0);
  end;
end $$;
with cambiado as (
  update public.lineas_pendientes set estado = 'descartada' where linea_clave = 'k3' returning 1
)
insert into resultado select 'A descarta su pendiente', count(*) from cambiado;

-- Límites por uso: un uso desconocido no pasa; «ia» deja 20 por hora (now() no avanza en la transacción)
insert into resultado values ('consumir_limite_de con un uso desconocido', public.consumir_limite_de('nada')::integer);
do $$
declare
  dentro integer := 0;
  ok     boolean;
begin
  for i in 1..61 loop
    ok := public.consumir_limite_de('ia');
    if ok then
      dentro := dentro + 1;
    end if;
    if i = 21 then
      insert into resultado values ('Llamada 21 a consumir_limite_de ia', ok::integer);
    end if;
  end loop;
  insert into resultado values ('Llamadas a consumir_limite_de ia dentro del límite', dentro);
end $$;
do $$
begin
  begin
    perform 1 from public.limite_usos;
    insert into resultado values ('authenticated lee limite_usos', 1);
  exception when insufficient_privilege then
    insert into resultado values ('authenticated lee limite_usos', 0);
  end;
end $$;

-- ── Emparejar un concierto de «Por revisar» (emparejar_concierto), como A y B ──
insert into public.conciertos (id, artista, fecha, emparejado)
  values ('c0000000-0000-0000-0000-0000000000a3', 'Por emparejar', '2022-04-02', 'revisar'),
         ('c0000000-0000-0000-0000-0000000000a4', 'Ya emparejado', '2022-04-03', 'si');
insert into public.canciones (concierto_id, posicion, titulo)
  values ('c0000000-0000-0000-0000-0000000000a3', 1, 'Vieja');

-- B intenta emparejar el concierto de A: excepción y la fila de A queda igual
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.emparejar_concierto('c0000000-0000-0000-0000-0000000000a3',
      '{"sala": "Ajena", "setlistfm_id": "5b6c7d8e"}'::jsonb, '[{"titulo": "Ajena", "en_encore": false}]'::jsonb);
    insert into resultado values ('B empareja un concierto de A', 1);
  exception when no_data_found then
    insert into resultado values ('B empareja un concierto de A', 0);
  end;
end $$;

-- A empareja el suyo: queda en «si» con los datos de setlist.fm y su setlist en orden (sustituye al viejo)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into resultado select 'El concierto de A sigue en revisar tras el intento de B', count(*) from public.conciertos
  where id = 'c0000000-0000-0000-0000-0000000000a3' and emparejado = 'revisar' and sala is null and setlistfm_id is null;
select public.emparejar_concierto('c0000000-0000-0000-0000-0000000000a3',
  '{"sala": "Sala Nueva", "ciudad": "Bilbao", "pais": "España", "setlistfm_id": "5b6c7d8e",
    "setlistfm_url": "https://www.setlist.fm/setlist/por-emparejar/2022/x.html", "artista_mbid": null}'::jsonb,
  '[{"titulo": "Primera", "en_encore": false}, {"titulo": "Bis", "en_encore": true}]'::jsonb);
insert into resultado select 'A empareja su concierto', count(*) from public.conciertos
  where id = 'c0000000-0000-0000-0000-0000000000a3' and emparejado = 'si' and sala = 'Sala Nueva'
    and ciudad = 'Bilbao' and setlistfm_id = '5b6c7d8e';
insert into resultado select 'Canciones de emparejar_concierto en orden', count(*) from public.canciones
  where concierto_id = 'c0000000-0000-0000-0000-0000000000a3'
    and ((posicion = 1 and titulo = 'Primera' and not en_encore) or (posicion = 2 and titulo = 'Bis' and en_encore));
insert into resultado select 'emparejar_concierto no cambia artista ni fecha', count(*) from public.conciertos
  where id = 'c0000000-0000-0000-0000-0000000000a3' and artista = 'Por emparejar' and fecha = '2022-04-02';
do $$
begin
  begin
    perform public.emparejar_concierto('c0000000-0000-0000-0000-0000000000a4', '{"sala": "Otra"}'::jsonb, '[]'::jsonb);
    insert into resultado values ('A empareja un concierto que ya no está en revisar', 1);
  exception when no_data_found then
    insert into resultado values ('A empareja un concierto que ya no está en revisar', 0);
  end;
end $$;

-- anon no lee pendientes ni gasta límites
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform 1 from public.lineas_pendientes;
    insert into resultado values ('anon lee lineas_pendientes', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon lee lineas_pendientes', 0);
  end;
  begin
    perform public.consumir_limite_de('ia');
    insert into resultado values ('anon ejecuta consumir_limite_de', 1);
  exception when insufficient_privilege then
    insert into resultado values ('anon ejecuta consumir_limite_de', 0);
  end;
end $$;

-- ── Comprobación ──
reset role;
do $$
declare r record;
begin
  for r in select * from resultado loop
    raise notice '% → %', r.paso, r.valor;
  end loop;

  -- A ve lo suyo
  if (select valor from resultado where paso = 'A ve sus festivales') is distinct from 1 then raise exception 'FALLO: A no ve su festival'; end if;
  if (select valor from resultado where paso = 'A ve sus conciertos') is distinct from 2 then raise exception 'FALLO: A no ve sus conciertos'; end if;
  if (select valor from resultado where paso = 'A ve sus acompañantes') is distinct from 2 then raise exception 'FALLO: A no ve sus acompañantes'; end if;
  if (select valor from resultado where paso = 'A ve sus enlaces de concierto') is distinct from 2 then raise exception 'FALLO: A no ve sus enlaces de concierto'; end if;
  if (select valor from resultado where paso = 'A ve sus enlaces de festival') is distinct from 1 then raise exception 'FALLO: A no ve sus enlaces de festival'; end if;
  if (select valor from resultado where paso = 'A ve sus canciones') is distinct from 3 then raise exception 'FALLO: A no ve sus canciones'; end if;

  -- Checks
  if (select valor from resultado where paso = 'A valora 5.5') is distinct from 0 then raise exception 'FALLO: se acepta una valoración de 5.5'; end if;
  if (select valor from resultado where paso = 'A valora 0') is distinct from 0 then raise exception 'FALLO: se acepta una valoración de 0'; end if;
  if (select valor from resultado where paso = 'A valora 3.3') is distinct from 0 then raise exception 'FALLO: se acepta una valoración de 3.3'; end if;
  if (select valor from resultado where paso = 'A crea un artista vacío') is distinct from 0 then raise exception 'FALLO: se acepta un artista vacío'; end if;
  if (select valor from resultado where paso = 'A pone un estado desconocido') is distinct from 0 then raise exception 'FALLO: se acepta un estado desconocido'; end if;
  if (select valor from resultado where paso = 'A crea un festival que acaba antes de empezar') is distinct from 0 then raise exception 'FALLO: se acepta un festival con fin anterior al inicio'; end if;
  if (select valor from resultado where paso = 'A pone el estado proximo') is distinct from 0 then raise exception 'FALLO: se acepta el estado proximo (se calcula por fecha)'; end if;
  if (select valor from resultado where paso = 'A crea un festival sin días') is distinct from 1 then raise exception 'FALLO: no se acepta un festival solo con el año'; end if;
  if (select valor from resultado where paso = 'A crea un festival con inicio y sin fin') is distinct from 0 then raise exception 'FALLO: se acepta un festival con inicio y sin fin'; end if;
  if (select valor from resultado where paso = 'A crea un festival de otro año') is distinct from 0 then raise exception 'FALLO: se acepta un festival con días de otro año'; end if;

  -- crear_concierto
  if (select valor from resultado where paso = 'A crea un concierto con crear_concierto') is distinct from 1 then raise exception 'FALLO: crear_concierto no crea el concierto emparejado y con su enlace'; end if;
  if (select valor from resultado where paso = 'Canciones de crear_concierto en orden') is distinct from 2 then raise exception 'FALLO: crear_concierto no guarda el setlist en orden'; end if;
  if (select valor from resultado where paso = 'Acompañantes tras crear_concierto') is distinct from 2 then raise exception 'FALLO: crear_concierto duplica acompañantes que ya existían'; end if;
  if (select valor from resultado where paso = 'Enlaces de crear_concierto') is distinct from 2 then raise exception 'FALLO: crear_concierto no enlaza a los acompañantes'; end if;
  if (select valor from resultado where paso = 'A repite el setlistfm_id') is distinct from 0 then raise exception 'FALLO: se acepta un setlistfm_id repetido'; end if;
  if (select valor from resultado where paso = 'A repite artista y fecha') is distinct from 0 then raise exception 'FALLO: se acepta el mismo artista el mismo día'; end if;
  if (select valor from resultado where paso = 'A repite artista y fecha con un insert') is distinct from 0 then raise exception 'FALLO: un insert directo acepta el mismo artista el mismo día'; end if;
  if (select valor from resultado where paso = 'A pasa 31 acompañantes a crear_concierto') is distinct from 0 then raise exception 'FALLO: crear_concierto acepta más de 30 acompañantes'; end if;
  if (select valor from resultado where paso = 'A pasa 151 canciones a crear_concierto') is distinct from 0 then raise exception 'FALLO: crear_concierto acepta más de 150 canciones'; end if;

  -- Fotos de artistas
  if (select valor from resultado where paso = 'A ve sus fotos de artistas') is distinct from 2 then raise exception 'FALLO: A no ve sus fotos de artistas (con foto y sin foto)'; end if;
  if (select valor from resultado where paso = 'A guarda una foto de otro servidor') is distinct from 0 then raise exception 'FALLO: se acepta una foto que no es de Wikimedia'; end if;
  if (select valor from resultado where paso = 'A guarda una foto con parámetros en la URL') is distinct from 0 then raise exception 'FALLO: se acepta una URL de foto con parámetros'; end if;
  if (select valor from resultado where paso = 'A guarda una foto sin licencia') is distinct from 0 then raise exception 'FALLO: se acepta una foto sin licencia'; end if;
  if (select valor from resultado where paso = 'B ve fotos de artistas de A') is distinct from 0 then raise exception 'FALLO: B ve las fotos de artistas de A'; end if;
  if (select valor from resultado where paso = 'B cambia fotos de artistas de A') is distinct from 0 then raise exception 'FALLO: B ha cambiado fotos de artistas de A'; end if;
  if (select valor from resultado where paso = 'B crea foto de artista a nombre de A') is distinct from 0 then raise exception 'FALLO: B ha creado una foto de artista a nombre de A'; end if;
  if (select valor from resultado where paso = 'anon lee fotos_artistas') is distinct from 0 then raise exception 'FALLO: anon puede leer fotos_artistas'; end if;

  -- Fecha aproximada
  if (select valor from resultado where paso = 'A apunta un concierto solo con el año') is distinct from 1 then raise exception 'FALLO: no se acepta un concierto solo con el año'; end if;
  if (select valor from resultado where paso = 'A apunta otro del mismo artista solo con el año') is distinct from 1 then raise exception 'FALLO: no se aceptan dos conciertos del mismo artista solo con el año'; end if;
  if (select valor from resultado where paso = 'A apunta el mismo artista con el día exacto') is distinct from 1 then raise exception 'FALLO: la única de artista y día se aplica a las fechas aproximadas'; end if;
  if (select valor from resultado where paso = 'A apunta un mes con día distinto de 1') is distinct from 0 then raise exception 'FALLO: se acepta un mes con día distinto de 1'; end if;
  if (select valor from resultado where paso = 'A apunta una precisión desconocida') is distinct from 0 then raise exception 'FALLO: se acepta una precisión de fecha desconocida'; end if;
  if (select valor from resultado where paso = 'A apunta un año futuro con crear_concierto') is distinct from 0 then raise exception 'FALLO: crear_concierto acepta una fecha aproximada futura'; end if;
  if (select valor from resultado where paso = 'crear_concierto guarda la fecha aproximada') is distinct from 1 then raise exception 'FALLO: crear_concierto no guarda la precisión de la fecha'; end if;

  -- Tope
  if (select valor from resultado where paso = 'A llega al tope de conciertos') is distinct from 3000 then raise exception 'FALLO: A no llega a 3000 conciertos'; end if;
  if (select valor from resultado where paso = 'A pasa del tope de conciertos') is distinct from 0 then raise exception 'FALLO: se aceptan más de 3000 conciertos'; end if;

  -- B no ve lo de A
  if (select valor from resultado where paso = 'B ve festivales de A') is distinct from 0 then raise exception 'FALLO: B ve los festivales de A'; end if;
  if (select valor from resultado where paso = 'B ve conciertos de A') is distinct from 0 then raise exception 'FALLO: B ve los conciertos de A'; end if;
  if (select valor from resultado where paso = 'B ve acompañantes de A') is distinct from 0 then raise exception 'FALLO: B ve los acompañantes de A'; end if;
  if (select valor from resultado where paso = 'B ve enlaces de concierto de A') is distinct from 0 then raise exception 'FALLO: B ve los enlaces de concierto de A'; end if;
  if (select valor from resultado where paso = 'B ve enlaces de festival de A') is distinct from 0 then raise exception 'FALLO: B ve los enlaces de festival de A'; end if;
  if (select valor from resultado where paso = 'B ve canciones de A') is distinct from 0 then raise exception 'FALLO: B ve las canciones de A'; end if;
  if (select valor from resultado where paso = 'B ve el concierto creado por A') is distinct from 0 then raise exception 'FALLO: B ve el concierto que A creó con crear_concierto'; end if;

  -- B no cambia lo de A
  if (select valor from resultado where paso = 'B cambia festivales de A') is distinct from 0 then raise exception 'FALLO: B ha cambiado festivales de A'; end if;
  if (select valor from resultado where paso = 'B cambia conciertos de A') is distinct from 0 then raise exception 'FALLO: B ha cambiado conciertos de A'; end if;
  if (select valor from resultado where paso = 'B cambia acompañantes de A') is distinct from 0 then raise exception 'FALLO: B ha cambiado acompañantes de A'; end if;
  if (select valor from resultado where paso = 'B cambia enlaces de concierto de A') is distinct from 0 then raise exception 'FALLO: B ha cambiado enlaces de concierto de A'; end if;
  if (select valor from resultado where paso = 'B cambia enlaces de festival de A') is distinct from 0 then raise exception 'FALLO: B ha cambiado enlaces de festival de A'; end if;
  if (select valor from resultado where paso = 'B cambia canciones de A') is distinct from 0 then raise exception 'FALLO: B ha cambiado canciones de A'; end if;

  -- B no borra lo de A
  if (select valor from resultado where paso = 'B borra festivales de A') is distinct from 0 then raise exception 'FALLO: B ha borrado festivales de A'; end if;
  if (select valor from resultado where paso = 'B borra conciertos de A') is distinct from 0 then raise exception 'FALLO: B ha borrado conciertos de A'; end if;
  if (select valor from resultado where paso = 'B borra acompañantes de A') is distinct from 0 then raise exception 'FALLO: B ha borrado acompañantes de A'; end if;
  if (select valor from resultado where paso = 'B borra enlaces de concierto de A') is distinct from 0 then raise exception 'FALLO: B ha borrado enlaces de concierto de A'; end if;
  if (select valor from resultado where paso = 'B borra enlaces de festival de A') is distinct from 0 then raise exception 'FALLO: B ha borrado enlaces de festival de A'; end if;
  if (select valor from resultado where paso = 'B borra canciones de A') is distinct from 0 then raise exception 'FALLO: B ha borrado canciones de A'; end if;

  -- B no crea a nombre de A
  if (select valor from resultado where paso = 'B crea festival a nombre de A') is distinct from 0 then raise exception 'FALLO: B ha creado un festival a nombre de A'; end if;
  if (select valor from resultado where paso = 'B crea concierto a nombre de A') is distinct from 0 then raise exception 'FALLO: B ha creado un concierto a nombre de A'; end if;
  if (select valor from resultado where paso = 'B crea acompañante a nombre de A') is distinct from 0 then raise exception 'FALLO: B ha creado un acompañante a nombre de A'; end if;
  if (select valor from resultado where paso = 'B crea enlace de concierto a nombre de A') is distinct from 0 then raise exception 'FALLO: B ha creado un enlace de concierto a nombre de A'; end if;
  if (select valor from resultado where paso = 'B crea enlace de festival a nombre de A') is distinct from 0 then raise exception 'FALLO: B ha creado un enlace de festival a nombre de A'; end if;
  if (select valor from resultado where paso = 'B crea canción a nombre de A') is distinct from 0 then raise exception 'FALLO: B ha creado una canción a nombre de A'; end if;

  -- B no enlaza filas de A
  if (select valor from resultado where paso = 'B ve lo suyo') is distinct from 1 then raise exception 'FALLO: B no ve su concierto'; end if;
  if (select valor from resultado where paso = 'B añade una canción a un concierto de A') is distinct from 0 then raise exception 'FALLO: B ha añadido una canción a un concierto de A'; end if;
  if (select valor from resultado where paso = 'B mete un concierto en el festival de A') is distinct from 0 then raise exception 'FALLO: B ha metido un concierto en el festival de A'; end if;
  if (select valor from resultado where paso = 'B mueve su concierto al festival de A') is distinct from 0 then raise exception 'FALLO: B ha movido su concierto al festival de A'; end if;
  if (select valor from resultado where paso = 'B enlaza su concierto con un acompañante de A') is distinct from 0 then raise exception 'FALLO: B ha enlazado su concierto con un acompañante de A'; end if;
  if (select valor from resultado where paso = 'B enlaza un concierto de A con su acompañante') is distinct from 0 then raise exception 'FALLO: B ha enlazado un concierto de A con su acompañante'; end if;
  if (select valor from resultado where paso = 'B enlaza su festival con un acompañante de A') is distinct from 0 then raise exception 'FALLO: B ha enlazado su festival con un acompañante de A'; end if;
  if (select valor from resultado where paso = 'B enlaza el festival de A con su acompañante') is distinct from 0 then raise exception 'FALLO: B ha enlazado el festival de A con su acompañante'; end if;

  -- Límite de peticiones
  if (select valor from resultado where paso = 'authenticated lee limite_peticiones') is distinct from 0 then raise exception 'FALLO: authenticated puede leer limite_peticiones'; end if;
  if (select valor from resultado where paso = 'Llamadas a consumir_limite dentro del límite') is distinct from 30 then raise exception 'FALLO: consumir_limite rechaza peticiones dentro del límite'; end if;
  if (select valor from resultado where paso = 'Llamada 31 a consumir_limite') is distinct from 0 then raise exception 'FALLO: consumir_limite deja pasar más de 30 peticiones'; end if;
  if (select valor from resultado where paso = 'crear_concierto sin sesión') is distinct from 0 then raise exception 'FALLO: crear_concierto funciona sin usuario en la sesión'; end if;

  -- anon no ve nada
  if (select valor from resultado where paso = 'anon lee festivales') is distinct from 0 then raise exception 'FALLO: anon puede leer festivales'; end if;
  if (select valor from resultado where paso = 'anon lee conciertos') is distinct from 0 then raise exception 'FALLO: anon puede leer conciertos'; end if;
  if (select valor from resultado where paso = 'anon lee acompanantes') is distinct from 0 then raise exception 'FALLO: anon puede leer acompanantes'; end if;
  if (select valor from resultado where paso = 'anon lee concierto_acompanantes') is distinct from 0 then raise exception 'FALLO: anon puede leer concierto_acompanantes'; end if;
  if (select valor from resultado where paso = 'anon lee festival_acompanantes') is distinct from 0 then raise exception 'FALLO: anon puede leer festival_acompanantes'; end if;
  if (select valor from resultado where paso = 'anon lee canciones') is distinct from 0 then raise exception 'FALLO: anon puede leer canciones'; end if;
  if (select valor from resultado where paso = 'anon ejecuta crear_concierto') is distinct from 0 then raise exception 'FALLO: anon puede ejecutar crear_concierto'; end if;

  -- Cascadas
  if (select valor from resultado where paso = 'Concierto del festival borrado sigue') is distinct from 1 then raise exception 'FALLO: borrar el festival no deja su concierto suelto y de A'; end if;
  if (select valor from resultado where paso = 'Enlaces del festival borrado') is distinct from 0 then raise exception 'FALLO: borrar el festival no se lleva sus enlaces'; end if;
  if (select valor from resultado where paso = 'Canciones del concierto borrado') is distinct from 0 then raise exception 'FALLO: borrar el concierto no se lleva sus canciones'; end if;
  if (select valor from resultado where paso = 'Enlaces del concierto borrado') is distinct from 0 then raise exception 'FALLO: borrar el concierto no se lleva sus enlaces'; end if;
  if (select valor from resultado where paso = 'Acompañantes tras borrar un concierto') is distinct from 2 then raise exception 'FALLO: borrar el concierto se lleva a las personas'; end if;

  -- Fase 4: importar_lote
  if (select valor from resultado where paso = 'importar_lote: creados') is distinct from 3 then raise exception 'FALLO: importar_lote no crea el concierto, el festival y el pendiente'; end if;
  if (select valor from resultado where paso = 'importar_lote: ya_estaban') is distinct from 0 then raise exception 'FALLO: importar_lote cuenta como repetido algo nuevo'; end if;
  if (select valor from resultado where paso = 'importar_lote repetido: creados') is distinct from 0 then raise exception 'FALLO: importar_lote duplica al repetir el lote'; end if;
  if (select valor from resultado where paso = 'importar_lote repetido: ya_estaban') is distinct from 3 then raise exception 'FALLO: importar_lote no cuenta lo que ya estaba'; end if;
  if (select valor from resultado where paso = 'importar_lote: mismo artista y día con otra línea') is distinct from 1 then raise exception 'FALLO: importar_lote acepta el mismo artista el mismo día con otra línea'; end if;
  if (select valor from resultado where paso = 'importar_lote: mismo festival y año con otra línea') is distinct from 1 then raise exception 'FALLO: importar_lote acepta el mismo festival el mismo año con otra línea'; end if;
  if (select valor from resultado where paso = 'A pasa 51 elementos a importar_lote') is distinct from 0 then raise exception 'FALLO: importar_lote acepta más de 50 elementos'; end if;
  if (select valor from resultado where paso = 'importar_lote guarda el concierto') is distinct from 1 then raise exception 'FALLO: importar_lote no guarda el concierto con su línea, estado y nota'; end if;
  if (select valor from resultado where paso = 'Canciones de importar_lote en orden') is distinct from 2 then raise exception 'FALLO: importar_lote no guarda el setlist en orden'; end if;
  if (select valor from resultado where paso = 'Enlaces de concierto de importar_lote') is distinct from 1 then raise exception 'FALLO: importar_lote no enlaza el concierto con su acompañante'; end if;
  if (select valor from resultado where paso = 'Enlaces de festival de importar_lote') is distinct from 1 then raise exception 'FALLO: importar_lote no enlaza el festival con su acompañante'; end if;
  if (select valor from resultado where paso = 'importar_lote guarda el pendiente') is distinct from 1 then raise exception 'FALLO: importar_lote no guarda el pendiente'; end if;

  -- Fase 4: pendientes
  if (select valor from resultado where paso = 'B ve pendientes de A') is distinct from 0 then raise exception 'FALLO: B ve los pendientes de A'; end if;
  if (select valor from resultado where paso = 'B cambia el estado de pendientes de A') is distinct from 0 then raise exception 'FALLO: B ha cambiado el estado de pendientes de A'; end if;
  if (select valor from resultado where paso = 'B borra pendientes de A') is distinct from 0 then raise exception 'FALLO: B ha borrado pendientes de A'; end if;
  if (select valor from resultado where paso = 'A cambia el texto de su pendiente') is distinct from 0 then raise exception 'FALLO: se puede cambiar el texto de un pendiente'; end if;
  if (select valor from resultado where paso = 'A descarta su pendiente') is distinct from 1 then raise exception 'FALLO: A no puede descartar su pendiente'; end if;
  if (select valor from resultado where paso = 'A apunta un pendiente con un motivo desconocido') is distinct from 0 then raise exception 'FALLO: se acepta un pendiente con un motivo desconocido'; end if;
  if (select valor from resultado where paso = 'anon lee lineas_pendientes') is distinct from 0 then raise exception 'FALLO: anon puede leer lineas_pendientes'; end if;

  -- Fase 4: límites por uso
  if (select valor from resultado where paso = 'anon ejecuta consumir_limite_de') is distinct from 0 then raise exception 'FALLO: anon puede ejecutar consumir_limite_de'; end if;
  if (select valor from resultado where paso = 'consumir_limite_de con un uso desconocido') is distinct from 0 then raise exception 'FALLO: consumir_limite_de deja pasar un uso desconocido'; end if;
  if (select valor from resultado where paso = 'Llamadas a consumir_limite_de ia dentro del límite') is distinct from 20 then raise exception 'FALLO: consumir_limite_de no deja 20 llamadas de ia por hora'; end if;
  if (select valor from resultado where paso = 'Llamada 21 a consumir_limite_de ia') is distinct from 0 then raise exception 'FALLO: consumir_limite_de deja pasar la llamada 21 de ia en una hora'; end if;
  if (select valor from resultado where paso = 'authenticated lee limite_usos') is distinct from 0 then raise exception 'FALLO: authenticated puede leer limite_usos'; end if;

  -- Emparejar desde «Por revisar»
  if (select valor from resultado where paso = 'B empareja un concierto de A') is distinct from 0 then raise exception 'FALLO: B ha emparejado un concierto de A'; end if;
  if (select valor from resultado where paso = 'El concierto de A sigue en revisar tras el intento de B') is distinct from 1 then raise exception 'FALLO: el intento de B ha cambiado el concierto de A'; end if;
  if (select valor from resultado where paso = 'A empareja su concierto') is distinct from 1 then raise exception 'FALLO: emparejar_concierto no deja el concierto emparejado con sus datos'; end if;
  if (select valor from resultado where paso = 'Canciones de emparejar_concierto en orden') is distinct from 2 then raise exception 'FALLO: emparejar_concierto no sustituye el setlist en orden'; end if;
  if (select valor from resultado where paso = 'emparejar_concierto no cambia artista ni fecha') is distinct from 1 then raise exception 'FALLO: emparejar_concierto cambia el artista o la fecha'; end if;
  if (select valor from resultado where paso = 'A empareja un concierto que ya no está en revisar') is distinct from 0 then raise exception 'FALLO: emparejar_concierto acepta un concierto que no está en revisar'; end if;

  -- Cada paso se ha apuntado una sola vez (ninguno se ha saltado)
  if (select count(*) from resultado) is distinct from 121 or (select count(distinct paso) from resultado) is distinct from 121 then
    raise exception 'FALLO: faltan o sobran pasos en la prueba (% apuntados)', (select count(*) from resultado);
  end if;

  -- Los datos de A siguen intactos
  if (select artista from public.conciertos where id = 'c0000000-0000-0000-0000-0000000000a1') is distinct from 'Florence + The Machine' then
    raise exception 'FALLO: el artista del concierto de A ha cambiado';
  end if;
  if (select valoracion from public.conciertos where id = 'c0000000-0000-0000-0000-0000000000a1') is distinct from 4.5 then
    raise exception 'FALLO: la valoración del concierto de A ha cambiado';
  end if;
  if (select count(*) from public.canciones where concierto_id = 'c0000000-0000-0000-0000-0000000000a1') is distinct from 2 then
    raise exception 'FALLO: las canciones del concierto de A han cambiado';
  end if;
  if (select string_agg(titulo, '|' order by posicion) from public.canciones
       where concierto_id = 'c0000000-0000-0000-0000-0000000000a1') is distinct from 'King|Dog Days Are Over' then
    raise exception 'FALLO: los títulos de las canciones de A han cambiado';
  end if;
  if (select string_agg(nombre, '|' order by nombre) from public.acompanantes
       where user_id = '00000000-0000-0000-0000-00000000000a') is distinct from 'Laura|Pablo' then
    raise exception 'FALLO: los acompañantes de A han cambiado';
  end if;
  if (select acompanante_id from public.concierto_acompanantes
       where concierto_id = 'c0000000-0000-0000-0000-0000000000a1') is distinct from 'a0000000-0000-0000-0000-0000000000a1' then
    raise exception 'FALLO: el enlace del concierto de A ha cambiado';
  end if;
  raise notice 'RLS OK';
end $$;

select paso, valor from resultado;

-- Solo se llega aquí si la comprobación no ha fallado. Va lo último para que sea lo que muestra el editor.
select 'RLS OK' as resultado;

rollback;
