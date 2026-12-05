-- Fase 3.5 · Fotos de artistas: caché por cuenta de la foto de cada artista.
--
-- - fotos_artistas: una fila por usuario y artista (id de MusicBrainz) con la foto, su autor, su licencia
--   y los enlaces de atribución. La escribe la Edge Function `fotos-artistas` con el JWT de la
--   usuaria (así rige la RLS) a partir de Wikidata/Wikimedia Commons; aquí solo se guarda y se valida.
-- - Una fila «sin foto» (el artista no tiene) lleva url, autor, licencia, licencia_url y pagina_url a nulo.
--   Así no se vuelve a preguntar por él a cada visita; consultada_en dice cuándo se miró.
-- - Los checks limitan la URL de la imagen a los servidores de Wikimedia y la página de atribución a Commons:
--   el dato llega de fuera y la app lo pinta en <img> y en enlaces, así que es entrada no confiable.
-- - RLS: cada fila es de su dueño. Sin delete para el cliente: las filas caen con el borrado de la cuenta.
-- - Tope de 3000 filas por cuenta, como los conciertos (como mucho un artista por concierto).

create table public.fotos_artistas (
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Id de MusicBrainz del artista (el mismo formato que conciertos.artista_mbid).
  artista_mbid   text not null check (artista_mbid ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  url            text check (url ~ '^https://(thumb|upload)\.wikimedia\.org/[^?#\s]+$' and char_length(url) <= 1000),
  autor          text check (char_length(autor) <= 120),
  licencia       text check (char_length(licencia) <= 40),
  licencia_url   text check (licencia_url ~ '^https?://' and char_length(licencia_url) <= 300),
  pagina_url     text check (pagina_url ~ '^https://commons\.wikimedia\.org/wiki/File:' and char_length(pagina_url) <= 300),
  consultada_en  timestamptz not null default now(),
  -- La clave primaria también cubre la FK de user_id.
  primary key (user_id, artista_mbid),
  -- Sin foto: todo a nulo. Con foto: al menos la licencia y la página de atribución.
  check (url is not null or (autor is null and licencia is null and licencia_url is null and pagina_url is null)),
  check (url is null or (licencia is not null and pagina_url is not null))
);

comment on table public.fotos_artistas is 'Caché de la foto de cada artista (Wikimedia) con su atribución; sin url = el artista no tiene foto. RLS: solo el dueño.';

-- ── RLS, permisos y política (iguales que en las demás tablas) ──

alter table public.fotos_artistas enable row level security;

revoke all on public.fotos_artistas from anon, authenticated;
-- Sin delete: las filas se van con la cuenta (on delete cascade).
grant select, insert, update on public.fotos_artistas to authenticated;

create policy "fotos_artistas: solo lo propio" on public.fotos_artistas
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ── Tope por cuenta ──

create trigger fotos_artistas_tope before insert on public.fotos_artistas
  for each row execute function public.tope_por_cuenta('3000');
