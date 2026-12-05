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

insert into public.festivales (id, nombre, ciudad, inicio, fin, valoracion, nota)
  values ('f0000000-0000-0000-0000-00000000000a', 'Mad Cool', 'Madrid', '2023-07-05', '2023-07-08', 4, 'Mucho calor');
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
    insert into public.festivales (nombre, inicio, fin) values ('Al revés', '2024-07-10', '2024-07-08');
    insert into resultado values ('A crea un festival que acaba antes de empezar', 1);
  exception when check_violation then
    insert into resultado values ('A crea un festival que acaba antes de empezar', 0);
  end;
end $$;

-- Tope: A llega a 3000 conciertos (ya tiene 2) y el siguiente se rechaza
insert into public.conciertos (artista, fecha)
  select 'Relleno ' || g, date '2000-01-01' + g from generate_series(1, 2998) as g;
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
    insert into public.festivales (user_id, nombre, inicio, fin)
      values ('00000000-0000-0000-0000-00000000000a', 'Falso', '2024-07-01', '2024-07-02');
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
end $$;

-- B crea sus propias filas (sin problema)
insert into public.festivales (id, nombre, inicio, fin)
  values ('f0000000-0000-0000-0000-00000000000b', 'Primavera Sound', '2024-05-29', '2024-06-01');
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

-- ── Sin sesión (anon): no ve nada ──
reset role;
set local role anon;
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

  -- anon no ve nada
  if (select valor from resultado where paso = 'anon lee festivales') is distinct from 0 then raise exception 'FALLO: anon puede leer festivales'; end if;
  if (select valor from resultado where paso = 'anon lee conciertos') is distinct from 0 then raise exception 'FALLO: anon puede leer conciertos'; end if;
  if (select valor from resultado where paso = 'anon lee acompanantes') is distinct from 0 then raise exception 'FALLO: anon puede leer acompanantes'; end if;
  if (select valor from resultado where paso = 'anon lee concierto_acompanantes') is distinct from 0 then raise exception 'FALLO: anon puede leer concierto_acompanantes'; end if;
  if (select valor from resultado where paso = 'anon lee festival_acompanantes') is distinct from 0 then raise exception 'FALLO: anon puede leer festival_acompanantes'; end if;
  if (select valor from resultado where paso = 'anon lee canciones') is distinct from 0 then raise exception 'FALLO: anon puede leer canciones'; end if;

  -- Cascadas
  if (select valor from resultado where paso = 'Concierto del festival borrado sigue') is distinct from 1 then raise exception 'FALLO: borrar el festival no deja su concierto suelto y de A'; end if;
  if (select valor from resultado where paso = 'Enlaces del festival borrado') is distinct from 0 then raise exception 'FALLO: borrar el festival no se lleva sus enlaces'; end if;
  if (select valor from resultado where paso = 'Canciones del concierto borrado') is distinct from 0 then raise exception 'FALLO: borrar el concierto no se lleva sus canciones'; end if;
  if (select valor from resultado where paso = 'Enlaces del concierto borrado') is distinct from 0 then raise exception 'FALLO: borrar el concierto no se lleva sus enlaces'; end if;
  if (select valor from resultado where paso = 'Acompañantes tras borrar un concierto') is distinct from 2 then raise exception 'FALLO: borrar el concierto se lleva a las personas'; end if;

  -- Cada paso se ha apuntado una sola vez (ninguno se ha saltado)
  if (select count(*) from resultado) is distinct from 57 or (select count(distinct paso) from resultado) is distinct from 57 then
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
