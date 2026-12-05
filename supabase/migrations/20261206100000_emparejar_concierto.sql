-- «Buscar otra vez» en Por revisar: empareja con setlist.fm un concierto que quedó en `revisar`.
--
-- Qué cambia:
-- - emparejar_concierto: pone sala, ciudad, país y datos de setlist.fm a un concierto en `revisar`,
--   lo deja en `emparejado = 'si'` y sustituye su setlist por el nuevo, todo en una transacción.
--   No toca artista, fecha, estado, acompañantes ni linea_clave.
--
-- Seguridad: security invoker (la RLS limita a los conciertos de quien llama). Un setlistfm_id que ya
-- tiene otro concierto da 23505 por el índice único que ya existe.

-- p_concierto: {sala, ciudad, pais, setlistfm_id, setlistfm_url, artista_mbid};
-- p_canciones: [{titulo, en_encore}] en el orden del setlist (posición desde 1).
create or replace function public.emparejar_concierto(p_id uuid, p_concierto jsonb, p_canciones jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_filas     integer;
  v_canciones jsonb := coalesce(p_canciones, '[]'::jsonb);
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión.' using errcode = '28000';
  end if;
  if jsonb_typeof(p_concierto) is distinct from 'object' then
    raise exception 'El concierto no es válido.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_canciones) <> 'array' then
    raise exception 'El setlist no es válido.' using errcode = '22023';
  end if;
  if jsonb_array_length(v_canciones) > 150 then
    raise exception 'Como mucho 150 canciones por concierto.' using errcode = '22023';
  end if;

  update public.conciertos
     set sala          = p_concierto ->> 'sala',
         ciudad        = p_concierto ->> 'ciudad',
         pais          = p_concierto ->> 'pais',
         setlistfm_id  = p_concierto ->> 'setlistfm_id',
         setlistfm_url = p_concierto ->> 'setlistfm_url',
         artista_mbid  = p_concierto ->> 'artista_mbid',
         emparejado    = 'si'
   where id = p_id and emparejado = 'revisar';
  get diagnostics v_filas = row_count;
  if v_filas <> 1 then
    raise exception 'No se ha encontrado el concierto.' using errcode = 'P0002';
  end if;

  -- Setlist nuevo en el orden del array, sustituyendo al que hubiera.
  delete from public.canciones where concierto_id = p_id;
  insert into public.canciones (concierto_id, posicion, titulo, en_encore)
  select p_id,
         s.posicion::smallint,
         s.cancion ->> 'titulo',
         coalesce((s.cancion ->> 'en_encore')::boolean, false)
    from jsonb_array_elements(v_canciones) with ordinality as s(cancion, posicion);
end;
$$;
revoke all on function public.emparejar_concierto(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.emparejar_concierto(uuid, jsonb, jsonb) to authenticated;
