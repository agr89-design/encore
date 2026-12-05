# Fase 3 · Proxy de setlist.fm — plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: usa superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para ejecutar este plan tarea a tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** añadir un concierto real desde el botón + buscándolo en setlist.fm (o a mano), guardarlo en Supabase con sala, ciudad y setlist, y verlo en Inicio y en su ficha, sin que la clave de setlist.fm salga del servidor.

**Arquitectura:** una Edge Function `setlistfm-proxy` (Deno, como `tmdb-proxy` de Butaca) con la clave como secreto, sesión comprobada con `auth.getUser`, lista blanca de dos operaciones validada con zod, límite por usuario en Postgres y CORS restringido. La limpieza de las respuestas de setlist.fm va en un módulo puro sin dependencias que también prueban los tests de la app. En la app, una pantalla «Añadir» llama al proxy y guarda con una función SQL `crear_concierto` (todo o nada, con RLS). Inicio y la ficha pasan a leer los datos reales mediante un contexto `HistoriaProvider`.

**Stack:** Expo 58 + expo-router, supabase-js 2.119.0, Supabase Edge Functions (Deno) con `npm:zod@4.6.7` y `npm:@supabase/supabase-js@2.119.0` (las mismas versiones que Butaca), Postgres con RLS, tests con `node --test`.

**Diseño:** `docs/superpowers/specs/2026-11-28-encore-design.md` (secciones 3, 5, 10 y 11) y `DISENO.md`.

## Decisiones de Ale para esta fase (05-12-2026)

- **Setlist entero en la base.** Las canciones se guardan en `canciones`. Ale lo decide sabiendo que las condiciones de la API de setlist.fm solo permiten caché de corta duración; se registra en `PLAN.md`. Se cumple lo demás: atribución con el enlace que da cada respuesta, sin `nofollow`, clave solo en el servidor.
- **Fotos de artistas: fuera de esta fase.** Las condiciones de Deezer (27-10-2026) reservan la API a desarrolladores aprobados y prohíben las copias locales. Se sustituye por una fase 3.5 con Wikidata y Wikimedia Commons a partir del mbid, con autor y licencia de cada foto. En esta fase siguen las iniciales.
- **«Próximo» se calcula por la fecha:** fecha igual o posterior a hoy (hora local) es próximo; anterior, historia. En `conciertos.estado` solo quedan `asistido` y `no_asistido` (no fui: cancelado o vendido).
- **Festivales sin días conocidos:** nueva columna `anio` obligatoria; `inicio` y `fin` pasan a opcionales, pero van juntas y en ese año.
- **Reemplazar el setlist:** se hace siempre dentro de una función SQL (borrar e insertar en la misma transacción). En esta fase solo se inserta, con `crear_concierto`.

## Restricciones globales

- Ninguna clave secreta en el cliente. Secreto del servidor: `SETLISTFM_API_KEY`. Orígenes permitidos: secreto `ALLOWED_ORIGINS` (de momento `http://localhost:8085`).
- Claude nunca ve ni pide la clave. Los secretos los pone Ale en el panel de Supabase (*Edge Functions → Secrets*) o con `supabase secrets set` en su terminal.
- **Antes de `db push --remote` y antes de `functions deploy`, pedir el OK de Ale.** La migración se ensaya antes en el SQL Editor dentro de una transacción con `ROLLBACK`.
- No se añaden dependencias a `app/package.json`. zod solo se importa en la Edge Function (`npm:zod@4.6.7`) y Ale lo aprueba al aprobar este plan.
- Atribución visible con el texto exacto **«Setlists de setlist.fm»**, enlazada a la `url` del setlist (o a `https://www.setlist.fm` si no hay), sin `nofollow`.
- setlist.fm: `GET https://api.setlist.fm/rest/1.0/search/setlists`, cabeceras `x-api-key`, `Accept: application/json` y `Accept-Language: es`; la fecha va como `dd-MM-yyyy`. Si no hay resultados, setlist.fm responde 404: es una lista vacía, no un error.
- Topes: búsqueda de 2 a 100 caracteres; 20 resultados por página; 150 canciones; 30 acompañantes de hasta 80 caracteres; cuerpo de la petición de hasta 2048 bytes; 30 peticiones por minuto y usuario; 8 s de espera máxima a setlist.fm.
- Textos de la app en español, estética de `DISENO.md` (botón principal naranja con texto negro, zonas táctiles de 44 px o más, márgenes de 24 px).
- Commit por tarea, sin push. El hook `.githooks/pre-commit` (gitleaks, tipos, tests y audit) tiene que pasar.

## Puntos a vigilar en la revisión

1. **«Hoy» en hora local:** un concierto de hoy es próximo hasta medianoche en Madrid, no según UTC (a las 00:30 de Madrid, en UTC aún es el día anterior). Lo prueba `hoyLocal` en la tarea 4.
2. **Sin resultados en setlist.fm:** su 404 se convierte en una lista vacía y la pantalla ofrece «Añadir a mano», sin mensaje de error. Lo prueban la tarea 2 (respuesta vacía) y la 3 (404 → `{ setlists: [] }`).
3. **El mismo concierto dos veces:** con el mismo setlist, o a mano con el mismo artista y fecha (cambiando mayúsculas o espacios), sale «Ya tienes este concierto» y no se duplica. Lo prueba `rls.sql` en la tarea 1.
4. **Setlists raros:** canciones de cinta (`tape`), sets vacíos, bis numerados 1 y 2, canciones sin nombre, fechas o ids mal formados. La limpieza los resuelve sin romper. Tarea 2.
5. **Doble pulsación en «Guardar»:** se guarda una sola vez. El botón se desactiva mientras guarda y la restricción de duplicados lo respalda (tareas 1 y 6).

---

### Task 1: Migración de la fase 3 y prueba de RLS

**Archivos:**
- Crear: `supabase/migrations/20261205110000_fase_3_setlistfm.sql`
- Modificar: `supabase/tests/rls.sql`

**Interfaces:**
- Produce:
  - Tabla `public.limite_peticiones (user_id uuid pk → auth.users on delete cascade, ventana_inicio timestamptz not null, cuenta integer not null)`, con RLS activado, sin políticas y con `revoke all` a `anon` y `authenticated`.
  - Función `public.consumir_limite(p_limite integer, p_ventana_segundos integer) returns boolean`: `security definer`, `set search_path = ''` y ventana fija, igual que `consume_rate_limit` en `../Butaca/supabase/migrations/20261111230000_proxy_tmdb.sql`. Se ejecuta solo con `authenticated`.
  - `conciertos.estado`: check `in ('asistido', 'no_asistido')`. Antes, `update … set estado = 'asistido' where estado = 'proximo'`. Comentario en la columna: «próximo se calcula: fecha >= hoy».
  - `conciertos.setlistfm_url text`, con check `char_length <= 300` y `~ '^https://www\.setlist\.fm/'`.
  - `festivales.anio smallint not null`, con check entre 1950 y 2100 (se rellena con `extract(year from inicio)` antes del `not null`). `inicio` y `fin` sin `not null`; checks `(inicio is null) = (fin is null)` y `inicio is null or extract(year from inicio) = anio`.
  - Función `public.crear_concierto(p_concierto jsonb, p_acompanantes text[], p_canciones jsonb) returns uuid`: `security invoker` (manda RLS), `set search_path = ''`, `execute` solo para `authenticated`.
    - `p_concierto`: `artista, fecha, sala, ciudad, pais, setlistfm_id, setlistfm_url, artista_mbid` (todo menos artista y fecha puede ser null).
    - `p_canciones`: array de `{titulo, en_encore}`; la posición es el orden del array, empezando en 1.
    - Fija `emparejado = 'si'` si hay `setlistfm_id` y `'no'` si no.
    - Acompañantes: `insert … on conflict (user_id, nombre_clave) do nothing`. Después busca sus ids por `nombre_clave = lower(btrim(nombre))` y los enlaza.
    - Si ya hay un concierto del usuario con la misma fecha y el mismo `lower(btrim(artista))`, lanza un error con `errcode = '23505'` (el mismo código que el duplicado de `setlistfm_id`).
    - Rechaza más de 30 acompañantes o más de 150 canciones.

- [ ] **Paso 1: Ampliar `supabase/tests/rls.sql` con estos casos, en el patrón de la tabla `resultado` y la comprobación final:**
  - A llama a `crear_concierto` con 2 canciones (la 2.ª, `en_encore = true`) y los acompañantes `{'laura ', 'Pablo'}`. Devuelve un id; las canciones quedan en posiciones 1 y 2; no se crean acompañantes nuevos (A sigue con `Laura|Pablo`) y el concierto queda enlazado a los dos.
  - A repite el mismo `setlistfm_id` → `unique_violation`. A repite el mismo artista con otras mayúsculas y espacios en la misma fecha, sin id → `unique_violation`.
  - B no ve el concierto creado por A.
  - `estado = 'proximo'` → rechazado.
  - Festival con `anio = 2025` y sin días → aceptado. Con `inicio` pero sin `fin` → rechazado. Con `inicio` en 2024 y `anio = 2025` → rechazado.
  - `authenticated` no puede hacer `select` en `limite_peticiones` → `insufficient_privilege`. Dos llamadas a `consumir_limite(1, 60)` devuelven `true` y luego `false`.
  - `anon` no puede ejecutar `crear_concierto` → `insufficient_privilege`.
  - Ajustar los `insert into public.festivales` que ya hay para que incluyan `anio`, y la prueba del «estado desconocido» si deja de cubrir algo.

- [ ] **Paso 2: Escribir la migración** con lo descrito en Interfaces. Comentario de cabecera en el estilo de `20261205100000_esquema_inicial.sql`.

- [ ] **Paso 3: Ensayo.** Pedir a Ale que pegue en el SQL Editor la migración entre `begin;` y `rollback;`, y después el `rls.sql` ampliado contra una copia ensayada de la misma forma (migración + `rls.sql` en la misma transacción, terminando en `rollback`). Esperado: sin errores y la última fila `RLS OK`.

- [ ] **Paso 4: Con el OK de Ale,** `npx --prefix app supabase db push --remote`. Esperado: aplica `20261205110000_fase_3_setlistfm.sql`. Después Ale vuelve a ejecutar `rls.sql` → `RLS OK`.

- [ ] **Paso 5: Commit**
```bash
git add supabase/migrations/20261205110000_fase_3_setlistfm.sql supabase/tests/rls.sql
git commit -m "feat: límite de peticiones, crear_concierto, festivales sin días y próximo por fecha"
```

### Task 2: Limpieza de las respuestas de setlist.fm

**Archivos:**
- Crear: `supabase/functions/setlistfm-proxy/limpieza.ts` (sin imports: lo cargan Deno y `node --test`)
- Test: `app/src/lib/limpiezaSetlistfm.test.ts` (importa `../../../supabase/functions/setlistfm-proxy/limpieza.ts`, como `persona.test.ts` en Butaca)

**Interfaces:**
- Produce:
```ts
export type CancionLimpia = { titulo: string; enEncore: boolean };
export type SetlistLimpio = {
  id: string;            // /^[0-9a-f]{4,16}$/
  url: string | null;    // solo si empieza por https://www.setlist.fm/ y mide <= 300
  fecha: string;         // YYYY-MM-DD
  artista: { nombre: string; mbid: string | null };
  sala: string | null; ciudad: string | null; pais: string | null; gira: string | null;
  canciones: CancionLimpia[];
};
export type BusquedaLimpia = { setlists: SetlistLimpio[]; total: number; pagina: number };
export const MAX_CANCIONES = 150;
export const MAX_RESULTADOS = 20;
export function aFechaSetlistfm(fecha: string): string;   // 'YYYY-MM-DD' → 'dd-MM-yyyy'
export function limpiarBusqueda(json: unknown): BusquedaLimpia;
```
- Correspondencia con la respuesta de setlist.fm:
  - `setlist[]` → `id`, `url`, `eventDate` (`dd-MM-yyyy`), `artist.{name, mbid}`, `venue.name`, `venue.city.name`, `venue.city.country.name`, `tour.name`.
  - Canciones en `sets.set[]`, cada set con `encore?: number` y `song[]` (`{ name, tape? }`).
- Reglas:
  - Se descarta el setlist con id o fecha no válidos, o sin nombre de artista.
  - `mbid` no válido → `null`.
  - Textos con `trim()` y recortados a artista 200, sala 200, ciudad 120, país 80, gira 200 y título 300; si quedan vacíos, `null`.
  - Fuera las canciones con `tape: true` o sin nombre. `enEncore` es true si el set tiene `encore >= 1`.
  - Como mucho `MAX_CANCIONES` canciones y `MAX_RESULTADOS` setlists. `total` y `pagina` son enteros de 0 en adelante (0 si faltan).

- [ ] **Paso 1: Tests que fallan** en `limpiezaSetlistfm.test.ts`:
  - `aFechaSetlistfm('2024-07-05') === '05-07-2024'`.
  - Una respuesta de ejemplo con un set normal de 2 canciones (una con `tape: true`), un set `encore: 1` con 1 canción y otro `encore: 2` con 1 → 3 canciones, las 2 últimas con `enEncore: true`.
  - País y ciudad salen de `venue.city`; `gira` de `tour.name`.
  - `limpiarBusqueda({})` y `limpiarBusqueda(null)` → `{ setlists: [], total: 0, pagina: 0 }`.
  - Se descartan: id `'XYZ'`, `eventDate` `'2024-07-05'` y artista sin nombre.
  - `mbid` `'no-es-uuid'` → `null`; url `'http://evil.example'` → `null`.
  - Un título de 400 caracteres se recorta a 300; 200 canciones se quedan en 150.
  - Un set sin `song` no rompe nada.

- [ ] **Paso 2:** `npm --prefix app test` → FAIL (no existe el módulo).

- [ ] **Paso 3: Implementar `limpieza.ts`** con ayudas locales como `esObjeto`, `lista` y `texto(v, max)` (el patrón de `tmdb-proxy/index.ts`).

- [ ] **Paso 4:** `npm --prefix app test` y `npm --prefix app run typecheck` → PASS.

- [ ] **Paso 5: Commit**
```bash
git add supabase/functions/setlistfm-proxy/limpieza.ts app/src/lib/limpiezaSetlistfm.test.ts
git commit -m "feat: limpieza de las respuestas de setlist.fm"
```

### Task 3: Edge Function `setlistfm-proxy`

**Archivos:**
- Crear: `supabase/functions/setlistfm-proxy/index.ts`
- Modificar: `supabase/config.toml` (añadir `[functions.setlistfm-proxy]` con `verify_jwt = false` y el comentario de Butaca: la sesión se comprueba dentro con `auth.getUser`)
- Crear: `DESPLIEGUE.md` (solo la sección «Edge Functions»: secretos, despliegue y comprobación)

**Interfaces:**
- Consume: `limpiarBusqueda`, `aFechaSetlistfm` y `BusquedaLimpia` (tarea 2); `consumir_limite` (tarea 1).
- Produce: `POST {SUPABASE_URL}/functions/v1/setlistfm-proxy`, que responde `BusquedaLimpia` a dos operaciones (zod `discriminatedUnion('op', …)` con `.strict()`):
  - `{ op: 'buscar_concierto', artista: string (trim, 2–100), fecha: 'YYYY-MM-DD' (regex y fecha real, años 1950–2100) }` → `artistName` + `date`, `p=1`.
  - `{ op: 'buscar_festival', nombre: string (trim, 2–100), anio: int 1950–2100, pagina: int 1–5 (por defecto 1) }` → `venueName` + `year` + `p`. Si `total` es 0, una segunda llamada con `tourName` en lugar de `venueName`.
- Errores: 405 (método), 403 (origen), 401 (sin sesión), 413 (cuerpo > 2048), 400 (JSON u operación), 429 (límite), 500 (configuración o límite), 502 (setlist.fm falla o tarda más de 8 s).
- Cabeceras: CORS solo para los orígenes de `ALLOWED_ORIGINS`, más `X-Content-Type-Options: nosniff` y `Cache-Control: private, no-store`.

- [ ] **Paso 1: Escribir `index.ts`** siguiendo el orden de `../Butaca/supabase/functions/tmdb-proxy/index.ts`: CORS → método → origen → configuración → sesión → tamaño → JSON → zod → límite (`consumir_limite(30, 60)`) → setlist.fm. Un 404 de setlist.fm se traduce en `limpiarBusqueda({})`. En los logs, nunca la clave ni el cuerpo; solo la operación y el estado.

- [ ] **Paso 2: `DESPLIEGUE.md`.** Ale pone `SETLISTFM_API_KEY` y `ALLOWED_ORIGINS=http://localhost:8085` en el panel (*Edge Functions → Secrets*). Se despliega con `npx --prefix app supabase functions deploy setlistfm-proxy`. Comprobaciones del paso 4.

- [ ] **Paso 3: Con el OK de Ale y los secretos puestos,** desplegar: `npx --prefix app supabase functions deploy setlistfm-proxy`. Esperado: «Deployed Function setlistfm-proxy».

- [ ] **Paso 4: Comprobar sin sesión** con `curl` contra `https://<proyecto>.supabase.co/functions/v1/setlistfm-proxy`:
  - `POST` sin `Authorization` → 401.
  - `POST` con `Origin: https://evil.example` → 403.
  - `GET` → 405.
  - `OPTIONS` con `Origin: http://localhost:8085` → 204 con `Access-Control-Allow-Origin: http://localhost:8085`.

  La llamada con sesión se prueba en la tarea 6 desde la app.

- [ ] **Paso 5: Commit**
```bash
git add supabase/functions/setlistfm-proxy/index.ts supabase/config.toml DESPLIEGUE.md
git commit -m "feat: Edge Function setlistfm-proxy con lista blanca, límite y CORS"
```

### Task 4: Utilidades de la app (fechas, acompañantes y tipos)

**Archivos:**
- Modificar: `app/src/lib/fechas.ts`, `app/src/lib/fechas.test.ts`
- Crear: `app/src/lib/acompanantes.ts`, `app/src/lib/acompanantes.test.ts`
- Modificar: `app/src/lib/historia.ts`, `app/src/lib/historia.test.ts`, `app/src/datos/tipos.ts`, y lo que pida el typecheck por el cambio en `Festival`

**Interfaces:**
- Produce:
  - `leerFecha(texto: string): Fecha | null`: acepta `D/M/AAAA`, `DD/MM/AAAA` y `DD-MM-AAAA` con espacios alrededor; `null` si la fecha no existe (`31/02/2025`) o el año no está entre 1950 y 2100.
  - `hoyLocal(ahora?: Date): Fecha`: fecha local, nunca `toISOString()`.
  - `esProximo(f: Fecha, hoy: Fecha): boolean`: `f >= hoy`.
  - `leerAcompanantes(texto: string): string[]`: separa por `/` y `,`, quita espacios y vacíos, elimina repetidos sin distinguir mayúsculas (se queda la primera forma), recorta a 80 caracteres, como mucho 30.
  - `tipos.ts`: `Concierto` gana `setlistfmUrl?: string`; en `Festival`, `inicio?` y `fin?` pasan a opcionales. Un festival sin días se ordena al final de su año (`edicion`) y su pantalla dice «Días por confirmar».

- [ ] **Paso 1: Tests que fallan:**
  - `leerFecha('5/7/2024') === '2024-07-05'`; `leerFecha(' 05-07-2024 ') === '2024-07-05'`.
  - `leerFecha('31/02/2025') === null`; `leerFecha('01/01/1949') === null`; `leerFecha('hoy') === null`.
  - `hoyLocal(new Date(2026, 11, 5, 0, 30)) === '2026-12-05'`.
  - `esProximo('2026-12-05', '2026-12-05') === true`; `esProximo('2026-12-04', '2026-12-05') === false`.
  - `leerAcompanantes('Laura/Pablo, ana ,Ana//') ` → `['Laura', 'Pablo', 'ana']`; `leerAcompanantes('')` → `[]`.
  - 40 nombres se quedan en 30.
  - En `historia.test.ts`: un festival sin `inicio` va detrás de los conciertos de su año.

- [ ] **Paso 2:** `npm --prefix app test` → FAIL.

- [ ] **Paso 3: Implementar** y arreglar lo que marque `npm --prefix app run typecheck` por `inicio?`/`fin?` (`historia.ts`, `festival/[id].tsx`, `FilaFestival.tsx`, `estadisticas.ts`).

- [ ] **Paso 4:** `npm --prefix app test` y `npm --prefix app run typecheck` → PASS.

- [ ] **Paso 5: Commit**
```bash
git add app/src/lib app/src/datos app/src/app app/src/components
git commit -m "feat: leer fechas y acompañantes, hoy en hora local y festivales sin días"
```

### Task 5: Capa de datos: proxy, lectura y guardado

**Archivos:**
- Crear: `app/src/lib/conciertos.ts`, `app/src/lib/conciertos.test.ts` (puros)
- Crear: `app/src/lib/setlistfm.ts` (llama al proxy), `app/src/lib/datos.ts` (lee y guarda en Supabase)
- Crear: `app/src/state/Historia.tsx`
- Modificar: `app/src/app/_layout.tsx` (`HistoriaProvider` dentro de la rama con sesión)

**Interfaces:**
- Consume: `SetlistLimpio` (tarea 2, mismo formato); `leerAcompanantes`, `esProximo` y `hoyLocal` (tarea 4); `crear_concierto` (tarea 1).
- Produce, en `conciertos.ts`:
```ts
export type SetlistEncontrado = SetlistLimpio;                       // se redefine el tipo aquí, sin importar de supabase/
export function aSetlistsEncontrados(v: unknown): SetlistEncontrado[]; // descarta lo que no tenga id, fecha y artista válidos
export type NuevoConcierto = {
  concierto: { artista: string; fecha: Fecha; sala: string | null; ciudad: string | null; pais: string | null;
               setlistfm_id: string | null; setlistfm_url: string | null; artista_mbid: string | null };
  acompanantes: string[];
  canciones: { titulo: string; en_encore: boolean }[];
};
export function nuevoDesdeSetlist(s: SetlistEncontrado, acompanantes: string): NuevoConcierto;
export function nuevoAMano(d: { artista: string; fecha: Fecha; sala: string; ciudad: string; pais: string }, acompanantes: string): NuevoConcierto;
export type FilaConciertoBD = { id: string; artista: string; fecha: string; sala: string | null; ciudad: string | null; pais: string | null;
  estado: 'asistido' | 'no_asistido'; valoracion: number | null; nota: string | null; favorito: boolean; festival_id: string | null;
  emparejado: 'si' | 'no' | 'revisar'; setlistfm_url: string | null;
  canciones: { posicion: number; titulo: string; en_encore: boolean; favorita: boolean }[];
  concierto_acompanantes: { acompanantes: { nombre: string } | null }[] };
export function aConcierto(f: FilaConciertoBD): Concierto & { noAsistido: boolean };          // canciones por posición; sala, ciudad y país null → ''; valoración redondeada a 1–5 hasta la fase 5
export function separarPorFecha(cs: (Concierto & { noAsistido?: boolean })[], hoy: Fecha): { historia: Concierto[]; proximos: Proximo[] };
export function mensajeAlGuardar(error: { code?: string } | null): string;  // '23505' → 'Ya tienes este concierto.'; otro → 'No se ha podido guardar. Inténtalo otra vez.'
```
- En `setlistfm.ts`:
  - `buscarConcierto(artista: string, fecha: Fecha): Promise<SetlistEncontrado[]>`
  - `buscarFestival(nombre: string, anio: number, pagina?: number): Promise<{ setlists: SetlistEncontrado[]; total: number }>`
  - `class ErrorSetlistfm extends Error { estado: number }`: el 429 da «Demasiadas búsquedas; espera un minuto.» y el resto, «No se ha podido consultar setlist.fm.».
- En `datos.ts`:
  - `leerHistoria(): Promise<{ conciertos: Concierto[]; noAsistidos: number; festivales: Festival[] }>` (un `select` con `canciones(...)` y `concierto_acompanantes(acompanantes(nombre))`).
  - `crearConcierto(n: NuevoConcierto): Promise<string>` (`supabase.rpc('crear_concierto', …)`; si falla, lanza `Error(mensajeAlGuardar(error))`).
- En `Historia.tsx`: `useHistoria(): { conciertos: Concierto[]; proximos: Proximo[]; festivales: Festival[]; cargando: boolean; error: string | null; recargar: () => Promise<void> }`. `conciertos` es solo la historia (sin próximos ni no asistidos).

- [ ] **Paso 1: Tests que fallan** en `conciertos.test.ts`:
  - `nuevoDesdeSetlist` copia sala, ciudad, país, id, url y mbid; las canciones salen como `{ titulo, en_encore }` en orden; `'Laura/Pablo'` da 2 acompañantes.
  - `nuevoAMano` con sala `'  '` da `sala: null` y todos los campos de setlist.fm a `null`.
  - `aConcierto` ordena por `posicion` una fila con las canciones desordenadas; `valoracion: 4.5` da 5 y `null` da `undefined`.
  - `separarPorFecha` con hoy `'2026-12-05'`: el del 05-12 va a `proximos` (titulo = artista); el del 04-12, a `historia`; uno `noAsistido`, a ninguno.
  - `mensajeAlGuardar({ code: '23505' })` → «Ya tienes este concierto.».
  - `aSetlistsEncontrados` descarta un elemento sin `id` y acepta uno válido.

- [ ] **Paso 2:** `npm --prefix app test` → FAIL.

- [ ] **Paso 3: Implementar** `conciertos.ts`, después `setlistfm.ts` y `datos.ts` (patrón de `../Butaca/app/src/lib/tmdb.ts` con `FunctionsHttpError`) y por último `Historia.tsx` (carga al montar, con `recargar` para después de guardar). Montar `HistoriaProvider` en `_layout.tsx` solo con sesión.

- [ ] **Paso 4:** `npm --prefix app test` y `npm --prefix app run typecheck` → PASS.

- [ ] **Paso 5: Commit**
```bash
git add app/src/lib app/src/state app/src/app/_layout.tsx
git commit -m "feat: capa de datos de conciertos y cliente del proxy de setlist.fm"
```

### Task 6: Pantalla «Añadir concierto» y botón +

**Archivos:**
- Crear: `app/src/app/anadir.tsx`
- Modificar: `app/src/app/_layout.tsx` (ruta `anadir` protegida), `app/src/app/index.tsx` (el + abre `/anadir`)
- Crear, si hace falta, `app/src/components/Atribucion.tsx`: `Atribucion({ url }: { url: string | null })`, el texto «Setlists de setlist.fm» enlazado con `Linking.openURL(url ?? 'https://www.setlist.fm')`, con `accessibilityRole="link"`

**Interfaces:**
- Consume: `buscarConcierto` y `ErrorSetlistfm`; `leerFecha` y `leerAcompanantes`; `nuevoDesdeSetlist`, `nuevoAMano` y `crearConcierto`; `useHistoria().recargar`.
- Produce: la ruta `/anadir`. Al guardar, `recargar()` y `router.replace('/concierto/<id>')`.

Pantalla con tres estados, en la estética de `DISENO.md` (cabecera con flecha, título «AÑADIR CONCIERTO», etiquetas en mayúsculas):
1. **Buscar:**
   - Campos «Artista» (máximo 100 caracteres) y «Fecha» (`DD/MM/AAAA`). Botón principal «BUSCAR», desactivado si `leerFecha` da `null` o el artista tiene menos de 2 caracteres. «Fecha no válida» debajo del campo cuando ya se ha escrito algo.
   - Debajo, enlace secundario «Añadir a mano».
2. **Resultados:**
   - Una fila por setlist: artista, `fechaCorta`, sala y ciudad, y «N canciones» (o «Sin setlist todavía»).
   - Debajo de la lista, `<Atribucion url={null} />`, y cada fila lleva su propio enlace a `url`.
   - Sin resultados: «No aparece en setlist.fm» y el botón «Añadir a mano», con artista y fecha ya rellenos.
   - Si falla: el mensaje de `ErrorSetlistfm` y «Reintentar».
3. **Confirmar:**
   - Para un resultado: la entrada de papel (`Entrada`) con sala y ciudad, el setlist en lista y el campo «Con quién fuiste» (pista: «Laura / Pablo»).
   - A mano: campos artista, fecha, sala, ciudad y país (opcional).
   - Botón «GUARDAR», desactivado mientras guarda; si `crearConcierto` lanza un error, su mensaje encima del botón.

- [ ] **Paso 1: Escribir la pantalla, la ruta y el enlace del +.**
- [ ] **Paso 2:** `npm --prefix app run typecheck` y `npm --prefix app test` → PASS.
- [ ] **Paso 3: Probar en el navegador** (`encore-web`, puerto 8085, con la sesión de Ale): buscar un concierto real que conozca, ver sala, ciudad y setlist, y guardarlo. Repetir el guardado → «Ya tienes este concierto.». Una búsqueda sin resultados abre «Añadir a mano» con los datos rellenos. Consola sin errores. Captura de pantalla para Ale.
- [ ] **Paso 4: Commit**
```bash
git add app/src/app/anadir.tsx app/src/app/_layout.tsx app/src/app/index.tsx app/src/components
git commit -m "feat: añadir un concierto desde setlist.fm o a mano"
```

### Task 7: Inicio y ficha con los datos reales

**Archivos:**
- Modificar: `app/src/app/index.tsx`, `app/src/app/concierto/[id].tsx`

**Interfaces:**
- Consume: `useHistoria()` (tarea 5); `Atribucion` (tarea 6); `historiaPorAnio`, `numeroEnHistoria` y `proximosOrdenados` (ya existen).
- Inicio:
  - Usa `conciertos`, `festivales` y `proximos` de `useHistoria()` en lugar de `CONCIERTOS`, `FESTIVALES` y `PROXIMOS`.
  - El aviso «sin emparejar» cuenta los conciertos con `emparejado === 'revisar'` (hoy, 0).
  - Mientras carga, nada de cifras inventadas: «Cargando…». Si hay error, el mensaje y «Reintentar».
  - Sin conciertos: «Aún no hay conciertos. Pulsa + para añadir el primero.».
- Ficha: busca el concierto por id en `useHistoria()` (historia y próximos); `numeroEnHistoria` sobre la historia real. Debajo del setlist va `<Atribucion url={concierto.setlistfmUrl ?? null} />`, que sustituye a la atribución de ejemplo si la había. Sin setlist: «Sin setlist».
- El resto de pantallas (estadísticas, festival e importar) siguen con `datos/ejemplo.ts` hasta sus fases.

- [ ] **Paso 1: Cambiar Inicio y la ficha.**
- [ ] **Paso 2:** `npm --prefix app run typecheck` y `npm --prefix app test` → PASS (ajustar los tests que dependieran de los datos de ejemplo en Inicio, si hay).
- [ ] **Paso 3: Navegador:** el concierto guardado en la tarea 6 sale en Inicio bajo su año, con el total correcto. La ficha muestra la entrada (con su número), el setlist con el bis separado y la atribución enlazada. Un concierto con fecha futura añadido a mano sale en «Próximos» y en el bloque naranja.
- [ ] **Paso 4: Commit**
```bash
git add app/src/app/index.tsx "app/src/app/concierto/[id].tsx"
git commit -m "feat: Inicio y ficha con los conciertos guardados"
```

### Task 8: Cierre de la fase

**Archivos:**
- Modificar: `PLAN.md`, `DISENO.md`, `docs/superpowers/specs/2026-11-28-encore-design.md`

- [ ] **Paso 1: Comprobar que la clave no está en el cliente:** `npx --prefix app expo export -p web --output-dir ../dist-prueba` (desde `app/`) y buscar en el resultado `api.setlist.fm`, `x-api-key` y `SETLISTFM`. Esperado: ninguna coincidencia. Borrar `dist-prueba` (no se sube).
- [ ] **Paso 2: Documentación:**
  - `PLAN.md`:
    - Fila 3 con ✅, lo hecho y la decisión sobre guardar los setlists frente a las condiciones de setlist.fm.
    - Nueva fila **3.5 · Fotos de artistas** (Wikidata y Wikimedia Commons por el mbid, con autor y licencia; la CSP de la fase 8 tendrá que permitir `upload.wikimedia.org`).
    - En la fase 8, la nota de la CSP (`connect-src` solo para Supabase; la app nunca llama a setlist.fm).
  - `DISENO.md` y la sección 10 del diseño: Deezer se descarta (condiciones del 27-10-2026) y lo sustituye Wikimedia; «próximo» se calcula por la fecha; un festival puede no tener días.
- [ ] **Paso 3: Revisión final:** el hook de pre-commit en verde, `rls.sql` en «RLS OK», y Ale prueba en el navegador el criterio de `PLAN.md`: «Añades un concierto buscándolo, sale con sala, ciudad y setlist, y la clave no aparece en el código del navegador».
- [ ] **Paso 4: Commit**
```bash
git add PLAN.md DISENO.md docs/superpowers/specs/2026-11-28-encore-design.md
git commit -m "docs: fase 3 hecha"
```

---

## Ampliación: fechas aproximadas y búsqueda por ciudad (decidido por Ale el 05-12-2026)

Ale puede no saber el día exacto de un concierto, pero acordarse de la ciudad o del año. Decisiones:

- **Búsqueda en setlist.fm con campos opcionales:** artista obligatorio y, además, al menos uno de fecha exacta, ciudad o año (ciudad y año se combinan). Los resultados traen la fecha exacta: al elegir uno, el concierto se guarda con día.
- **A mano, fecha aproximada:** se admite el día exacto, el mes y año, o solo el año. La ficha muestra lo que se puso («28 de abril de 2023», «abril de 2023», «2023»).
- **Duplicados:** solo se bloquean los de día exacto (mismo artista, mismo día). Dos conciertos del mismo artista con la misma fecha aproximada se permiten.
- **Próximos:** una fecha aproximada nunca es «próximo»; solo se admite si ya ha empezado (el primer día del mes o del año es hoy o anterior).

Modelo: `conciertos.fecha` sigue siendo `date not null` y guarda el primer día del mes o del año; la nueva columna `fecha_precision` dice qué parte es real. Así el orden, los índices y los filtros por año no cambian.

### Task 9: Fecha aproximada en la base

**Archivos:**
- Crear: `supabase/migrations/20261205120000_fecha_aproximada.sql` (la de la fase 3 ya está aplicada: no se toca)
- Modificar: `supabase/tests/rls.sql`

**Interfaces:**
- Produce:
  - `conciertos.fecha_precision text not null default 'dia'`, check `in ('dia', 'mes', 'anio')`.
  - Check `conciertos_fecha_precision_check`: `fecha_precision = 'dia' or (fecha_precision = 'mes' and extract(day from fecha) = 1) or (fecha_precision = 'anio' and extract(day from fecha) = 1 and extract(month from fecha) = 1)`.
  - El índice único `conciertos_user_fecha_artista_key` se sustituye por uno parcial con el mismo nombre y columnas, `where fecha_precision = 'dia'`.
  - `crear_concierto` (misma firma, `create or replace`, mismos grants) lee `p_concierto ->> 'fecha_precision'` (null → `'dia'`) y lo inserta. Con precisión `mes`/`anio` y `fecha > current_date` lanza `22023` («Una fecha aproximada no puede ser futura.»). El resto de la función no cambia.

- [ ] **Paso 1: Ampliar `rls.sql`:** concierto con `fecha_precision = 'anio'` y fecha `2019-01-01` → aceptado; un segundo igual (mismo artista) → aceptado; `'mes'` con `2019-03-15` → rechazado (check); `'anio'` en un año futuro vía `crear_concierto` → `22023`; el duplicado de día exacto sigue dando `unique_violation`; `fecha_precision = 'semana'` → rechazado.
- [ ] **Paso 2: Escribir la migración**, con cabecera en el estilo de las anteriores.
- [ ] **Paso 3: Ensayo** (el controlador con Ale): migración + `rls.sql` entre `begin;` y `rollback;` → `RLS OK`. **`db push --remote` solo con el OK de Ale.**
- [ ] **Paso 4: Commit** `feat: fecha aproximada (mes o año) en los conciertos`

### Task 10: Búsqueda por ciudad o año en el proxy

**Archivos:**
- Modificar: `supabase/functions/setlistfm-proxy/index.ts`, `app/src/lib/setlistfm.ts`

**Interfaces:**
- Produce:
  - `buscar_concierto` pasa a `{ op, artista: Nombre, fecha?: Fecha, ciudad?: Nombre, anio?: Anio, pagina: entero 1–10 (por defecto 1) }`, `.strict()`, con estas reglas (zod `refine`/`superRefine`): al menos uno de `fecha`, `ciudad`, `anio`; `fecha` y `anio` no van juntos.
  - Parámetros a setlist.fm: `artistName`, `date` (`dd-MM-yyyy`) si hay fecha, `cityName` si hay ciudad, `year` si hay año, `p` = página.
  - App: `buscarConcierto(b: { artista: string; fecha?: Fecha; ciudad?: string; anio?: number; pagina?: number }): Promise<{ setlists: SetlistEncontrado[]; total: number }>` (ahora devuelve también `total`, como `buscarFestival`).
  - Comentario de cabecera del proxy actualizado. Mismo orden de comprobaciones, límite y CORS.
- [ ] **Paso 1:** cambiar el esquema y `ejecutar`. Comprobación con `deno check` si está disponible; si no, `npx --prefix app tsc --noEmit` de la app y lectura atenta.
- [ ] **Paso 2:** cambiar `buscarConcierto` en la app y su único llamador (`anadir.tsx`) lo justo para que compile (la pantalla nueva es la tarea 11).
- [ ] **Paso 3: Commit** `feat: buscar conciertos por ciudad o año`
- El despliegue lo hace el controlador **con el OK de Ale**, y repite los curl (401/403/405/204).

### Task 11: Pantalla de añadir y fechas aproximadas en la app

**Archivos:**
- Modificar: `app/src/lib/fechas.ts` (+ `fechas.test.ts`), `app/src/datos/tipos.ts`, `app/src/lib/conciertos.ts` (+ test), `app/src/lib/datos.ts`, `app/src/lib/estadisticas.ts` (+ test), `app/src/app/anadir.tsx`, `app/src/components/Entrada.tsx`, `app/src/components/bloques.tsx` (`ColumnaFecha`), `app/src/components/FilaConcierto.tsx`, `app/src/app/concierto/[id].tsx`, `app/src/app/estadisticas/anio.tsx`

**Interfaces:**
- Produce:
  - `type PrecisionFecha = 'dia' | 'mes' | 'anio'` en `tipos.ts`; `Concierto.fechaPrecision?: 'mes' | 'anio'` (ausente = día exacto).
  - `leerFechaAproximada(texto: string): { fecha: Fecha; precision: PrecisionFecha } | null` — admite lo de `leerFecha`, `M/AAAA`, `MM/AAAA`, `MM-AAAA` y `AAAA`; año 1950–2100; mes 1–12; devuelve el primer día del mes o del año.
  - `leerAnio(texto: string): number | null` — 4 cifras, 1950–2100.
  - `fechaAproximadaValida(f: Fecha, p: PrecisionFecha, hoy: Fecha): boolean` — día exacto siempre; mes/año solo si `f <= hoy`.
  - `textoFecha(f: Fecha, p?: PrecisionFecha): string` — `'28 ABR 2023'`, `'ABR 2023'`, `'2023'`; `fechaLarga(f, p?)` — `'28 de abril de 2023'`, `'abril de 2023'`, `'2023'`.
  - `partesFechaCorta(f, p?)`: con `'mes'` → `{ dia: '—', mes: 'ABR' }`; con `'anio'` → `{ dia: '—', mes: '' }`. Las etiquetas accesibles de `Entrada`, `ColumnaFecha` y `FilaConcierto` usan `textoFecha` (nunca leen «guion»).
  - `datos.ts` lee `fecha_precision`; `aConcierto` la pasa a `fechaPrecision` (solo si no es `'dia'`); `conciertoAMano` acepta la precisión y la envía en `p_concierto.fecha_precision`.
  - `separarPorFecha`: un concierto con `fechaPrecision` va siempre a la historia.
  - Estadísticas: `porMes` no cuenta los de precisión `'anio'` (no se sabe el mes).
- Pantalla `anadir.tsx`:
  - **Buscar:** Artista (obligatorio), Fecha (DD/MM/AAAA), Ciudad y Año, con la ayuda «Pon la fecha si la sabes; si no, la ciudad, el año o los dos». «Buscar» se activa con artista válido y al menos uno de fecha/ciudad/año; fecha y año juntos → mensaje «Pon la fecha o el año, no los dos.». Fecha o año mal escritos → mensaje junto al campo.
  - **Resultados:** como ahora (fecha, sala, ciudad, canciones) y, si `total` supera los mostrados, botón «Ver más» que pide la página siguiente y los añade (hasta la página 10).
  - **A mano:** el campo Fecha admite `DD/MM/AAAA`, `MM/AAAA` o `AAAA` (placeholder `DD/MM/AAAA, MM/AAAA o AAAA`, `maxLength` 10) y muestra debajo cómo se guardará («Se guardará como abril de 2023»). Fecha aproximada futura → «Una fecha aproximada no puede ser futura.». Si se viene de una búsqueda sin resultados, los campos (artista, ciudad, fecha o año) pasan al formulario.
- [ ] **Paso 1: Tests primero** en `fechas.test.ts` (los formatos válidos e inválidos de `leerFechaAproximada`, `29/02/2023`, `13/2023`, `1949`, `textoFecha`, `fechaLarga`, `fechaAproximadaValida` con hoy `2026-12-05`: `2026-12-01` mes → true, `2027-01-01` año → false), `conciertos.test.ts` (`aConcierto` con `'anio'`, `separarPorFecha` con un aproximado de este año, `conciertoAMano` envía `fecha_precision`) y `estadisticas.test.ts` (`porMes` sin los de año).
- [ ] **Paso 2: Implementar** y `npm test` + `npm run typecheck` en `app/`.
- [ ] **Paso 3: Commit** `feat: buscar por ciudad o año y guardar con fecha aproximada`
- La prueba en el navegador la hace el controlador (búsqueda por ciudad sin guardar) y Ale (guardado).

## Ampliación: borrar un concierto (decidido por Ale el 05-12-2026)

Si Ale se equivoca al añadir, tiene que poder borrar. Editar (artista, fecha y precisión, sala, ciudad, país, con quién) queda para la fase 5, dentro de la ficha completa. La base ya lo permite: `delete` concedido a `authenticated` con RLS «solo lo propio», y `canciones` y `concierto_acompanantes` se borran en cascada (los acompañantes se conservan).

### Task 12: Borrar un concierto desde la ficha

**Archivos:**
- Modificar: `app/src/lib/datos.ts`, `app/src/app/concierto/[id].tsx`
- Test: lo que sea lógica pura (p. ej. el texto de error) en `app/src/lib/conciertos.test.ts`; la pantalla se prueba en el navegador.

**Interfaces:**
- Produce: `borrarConcierto(id: string): Promise<void>` en `datos.ts`: `supabase.from('conciertos').delete().eq('id', id).select('id')`; si hay error o no se ha borrado exactamente una fila, lanza `Error('No se ha podido borrar. Inténtalo otra vez.')`.
- Ficha (`concierto/[id].tsx`): al final, debajo de todo, un botón secundario «Borrar concierto». Al pulsarlo, en la misma pantalla (sin `Alert`, que no funciona en la web) aparece la confirmación «¿Borrar este concierto? No se puede deshacer.» con «Sí, borrar» y «Cancelar». Al confirmar: botón desactivado mientras borra (con guardia `useRef` contra doble pulsación), `borrarConcierto`, `recargar()` y volver a Inicio con `router.replace('/')`. Si falla, el mensaje bajo los botones y la ficha sigue igual. Vale igual para conciertos de la historia y próximos. Zonas táctiles ≥ 44 px; etiquetas accesibles claras.
- [ ] **Paso 1:** `borrarConcierto` y la ficha. `npm test` y `npm run typecheck` en `app/`.
- [ ] **Paso 2: Commit** `feat: borrar un concierto desde su ficha`
