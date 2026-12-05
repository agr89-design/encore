# Fase 3.5 · Fotos de artistas — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** que la ficha y las filas de Inicio muestren la foto del artista (Wikidata → Wikimedia Commons, a partir del mbid de setlist.fm), con autor y licencia; sin foto, las iniciales.

**Arquitectura:**
- Una Edge Function nueva, `fotos-artistas`, recibe hasta 10 mbids.
- Para cada mbid busca el elemento de Wikidata y su foto con una sola consulta SPARQL (`P434` = mbid, `P18` = imagen).
- Después pide a Commons la miniatura de 500 px, el autor y la licencia de esas fotos, también en una sola petición.
- Filtra las licencias, deja el autor en texto plano y guarda el resultado en la tabla `fotos_artistas`. La tabla lleva RLS y una fila por usuario y mbid; si no hay foto, la fila se guarda vacía.
- La app lee esa caché junto con la historia y solo pide a la función los mbids que faltan o que están caducados.

**Stack:** Supabase (Postgres con RLS, Edge Functions en Deno con `npm:zod@4.6.7` y `npm:@supabase/supabase-js@2.119.0`, que ya se usan), Expo y React Native con `Image`. **Sin dependencias nuevas.**

**Spec:** `PLAN.md` (fila 3.5), `DISENO.md` («La entrada de papel») y `docs/superpowers/specs/2026-11-28-encore-design.md` §10 («Fotos de artistas»).

## Decisiones aprobadas por Ale (05-12-2026)

- **Caché:** tabla `fotos_artistas` con una fila por usuario y mbid, con RLS. Una fila sin foto también se guarda.
  - Una foto encontrada se vuelve a consultar a los **90 días**; una fila sin foto, a los **30**.
- **Conciertos sin mbid:** solo las iniciales. Nunca se busca por nombre.
- **Licencias aceptadas:** CC0, dominio público, CC BY y CC BY-SA, de cualquier versión. Cualquier otra, o una desconocida, cuenta como «sin foto».
  - CC BY y CC BY-SA necesitan autor: si no lo hay, también cuenta como «sin foto».
- **Atribución en la ficha:** una línea bajo la foto, «Foto: {autor} · {licencia} · Wikimedia Commons», con enlace a la página del archivo y a la licencia.
- **Atribución en Inicio:** pie «Fotos de Wikimedia Commons · Créditos», que abre la pantalla `/creditos` con artista, autor y licencia de cada foto.
- **User-Agent:** `Encore/0.35 (https://github.com/agr89-design/encore) supabase-edge-function`.

## Restricciones globales

- Ninguna clave en el cliente. La app solo llama a la función `fotos-artistas`; nunca habla con Wikidata ni con Commons.
- Condiciones de Wikimedia, comprobadas el 05-12:
  - el User-Agent de arriba en **cada** petición;
  - peticiones en serie, nunca en paralelo, y `Accept-Encoding: gzip`;
  - si responde 429 o un error 5xx, se para y no se guarda nada; la app lo reintentará en otra carga;
  - miniaturas solo a anchos estándar: se pide `iiurlwidth=500`.
- La URL de la foto solo puede ser `https://thumb.wikimedia.org/…` o `https://upload.wikimedia.org/…`, sin los parámetros `utm_*`. Lo comprueban el servidor y un check de la tabla.
  - Comprobado en vivo: `thumburl` viene de **thumb.wikimedia.org**. La CSP de la fase 8 tiene que permitir los dos hosts.
- Commons devuelve `Artist` en HTML. Se pasa a texto plano, sin etiquetas, sin entidades y con los espacios colapsados, y se recorta a **120** caracteres. La app nunca recibe HTML.
- Límites de longitud en la tabla:

  | Campo | Máximo |
  | --- | --- |
  | `autor` | 120 |
  | `licencia` | 40 |
  | `url` | 1000 |
  | `licencia_url` y `pagina_url` | 300 |

- Tope de **3000** filas por cuenta en `fotos_artistas`, con el `tope_por_cuenta` que ya existe.
- Las peticiones a la función cuentan en `consumir_limite()`: 30 por minuto.
- Cada tarea cierra con un commit con el hook de `.githooks/pre-commit` en verde (gitleaks, tipos, tests y audit). Sin push.
- **No** se hace `db push --remote` ni `functions deploy` dentro de las tareas. Va al final, con permiso de Ale.

## Formas de los datos (comunes a todas las tareas)

```ts
// supabase/functions/fotos-artistas/wikimedia.ts  (y redefinida en app/src/lib/fotos.ts)
export type FotoLimpia = {
  url: string;          // https://thumb.wikimedia.org/... o https://upload.wikimedia.org/..., sin query
  autor: string | null; // texto plano, ≤120; null solo con CC0 o dominio público
  licencia: string;     // LicenseShortName, ≤40 (p. ej. «CC BY-SA 4.0», «CC0», «Public domain»)
  licenciaUrl: string | null; // http(s), ≤300
  paginaUrl: string;    // https://commons.wikimedia.org/wiki/File:...
};
// Respuesta de la función: { fotos: { mbid: string; foto: FotoLimpia | null }[] }
```

## Lo que conviene vigilar en la revisión

1. **Un mbid con varios elementos o varias imágenes en Wikidata:** se usa la primera imagen en orden alfabético del nombre de archivo, para que el resultado no cambie entre llamadas, y no se rompe nada. Prueba en la tarea 2.
2. **Commons normaliza el título, o el archivo ya no existe (`missing: true`):** ese mbid queda «sin foto» y los demás siguen. Prueba en la tarea 2.
3. **`Artist` con HTML hostil o muy largo** (`<script>`, entidades, 5000 caracteres): sale texto plano de 120 caracteres como máximo. Prueba en la tarea 2.
4. **Wikimedia caído o con 429:** la función devuelve 200 con las fotos que ya tenía en caché e `incompleto: true`, y no guarda filas «sin foto» falsas. La app se queda con las iniciales. Prueba en la tarea 2 (`debeGuardar`) y revisión del código en la tarea 3.
5. **Una URL de foto que no carga** (404 o sin red): `FotoArtista` vuelve a las iniciales con `onError`. Prueba manual en la tarea 5.

---

### Task 1: Tabla `fotos_artistas` con RLS y su prueba

**Archivos:**
- Crear: `supabase/migrations/20261205130000_fotos_artistas.sql`
- Modificar: `supabase/tests/rls.sql` (nuevos pasos antes de la comprobación final y su `raise exception` correspondiente)

**Interfaces que deja a las demás tareas:** tabla `public.fotos_artistas` con las columnas `user_id uuid default auth.uid()`, `artista_mbid text`, `url text null`, `autor text null`, `licencia text null`, `licencia_url text null`, `pagina_url text null` y `consultada_en timestamptz default now()`. Clave primaria `(user_id, artista_mbid)`.

- [ ] **Paso 1: escribir la migración.**
  - Cabecera de comentarios en el estilo de `20261205110000_fase_3_setlistfm.sql`.
  - `artista_mbid` con el mismo check de uuid que `conciertos.artista_mbid`.
  - Checks:
    - `url ~ '^https://(thumb|upload)\.wikimedia\.org/[^?#\s]+$'` y `char_length(url) <= 1000`;
    - `pagina_url ~ '^https://commons\.wikimedia\.org/wiki/File:'` y `char_length(pagina_url) <= 300`;
    - `licencia_url ~ '^https?://'` y `char_length(licencia_url) <= 300`;
    - las longitudes de `autor` y `licencia` de la tabla de restricciones globales;
    - «sin foto» va todo a nulo: `url is null` implica `autor`, `licencia`, `licencia_url` y `pagina_url` nulos; `url is not null` implica `licencia` y `pagina_url` no nulos.
  - Permisos: `alter table … enable row level security`, `revoke all … from anon, authenticated` y `grant select, insert, update on … to authenticated`. Sin `delete`: las filas caen con `on delete cascade` del usuario.
  - Una sola política, `"fotos_artistas: solo lo propio"`, para todo, con `using (user_id = auth.uid()) with check (user_id = auth.uid())`. Mismo patrón que las demás tablas.
  - Trigger `fotos_artistas_tope before insert … tope_por_cuenta('3000')`.

- [ ] **Paso 2: añadir a `rls.sql` estos pasos y su comprobación final.** Valor esperado entre paréntesis.
  - A inserta la foto de un mbid fijo, `11111111-1111-1111-1111-111111111111`, con `url = 'https://thumb.wikimedia.org/x/500px-a.jpg'`, y una fila «sin foto» de otro mbid (inserción correcta).
  - B lee las fotos de A (0 filas).
  - B actualiza la foto de A (0 filas afectadas).
  - B inserta una fila con `user_id` de A (`insufficient_privilege` o `check_violation` de la política → 0).
  - A inserta una URL `https://example.com/a.jpg` (`check_violation` → 0).
  - A inserta una URL con `?utm_source=x` (`check_violation` → 0).
  - A inserta una fila con `url` y sin `licencia` (`check_violation` → 0).
  - `anon` lee `fotos_artistas` (`insufficient_privilege` → 0).

- [ ] **Paso 3: prueba local sin desplegar.** Sin `db push`. Ejecuta la migración y `rls.sql` contra Postgres solo si hay un entorno local de Supabase; si no, déjalo para el ensayo con ROLLBACK que hará Ale. Comprueba al menos la sintaxis repasando el SQL a mano.

- [ ] **Paso 4: commit.** `feat: caché de fotos de artistas con RLS`

### Task 2: Módulo puro `wikimedia.ts` (consulta y limpieza)

**Archivos:**
- Crear: `supabase/functions/fotos-artistas/wikimedia.ts`
- Test: `app/src/lib/fotosWikimedia.test.ts`. Importa el módulo como `limpiezaSetlistfm.test.ts` importa `limpieza.ts`. Sin red.

**Interfaces que deja** (todas puras y exportadas):
- `USER_AGENT = 'Encore/0.35 (https://github.com/agr89-design/encore) supabase-edge-function'`
- `ANCHO_MINIATURA = 500`, `MAX_AUTOR = 120`, `MAX_MBIDS = 10`
- `consultaSparql(mbids: string[]): string`: `SELECT ?mbid ?img WHERE { VALUES ?mbid { "…" } ?item wdt:P434 ?mbid . ?item wdt:P18 ?img }`. Los mbids ya llegan validados como uuid.
- `leerSparql(json: unknown): Map<string, string>`: de mbid a título `File:<nombre>`.
  - `img` tiene la forma `http(s)://commons.wikimedia.org/wiki/Special:FilePath/<nombre codificado>`; el nombre se descodifica.
  - Con varias imágenes para un mbid se queda el título menor con `localeCompare`.
  - Descarta los bindings mal formados.
- `urlImageinfo(titulos: string[]): string`: `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=500&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl|License|AttributionRequired&titles=<títulos unidos por |>`.
- `leerImageinfo(json: unknown): Map<string, FotoLimpia | null>`: la clave es el título pedido, siguiendo `query.normalized` (`from` → `to`).
- `textoPlano(html: string, max: number): string | null`: quita las etiquetas y descodifica `&amp; &lt; &gt; &quot; &#39; &#NNN; &#xHH;`. Después colapsa los espacios, hace `trim`, recorta a `max` caracteres y devuelve `null` si queda vacío.
- `licenciaAceptada(codigo: string): 'libre' | 'atribucion' | null`. Recibe `extmetadata.License.value` en minúsculas.
  - `cc0` y los que empiezan por `pd` → `'libre'`.
  - `/^cc-by(-sa)?-\d(\.\d)?/` → `'atribucion'`.
  - Todo lo demás → `null`, incluidos `cc-by-nc…`, `cc-by-nd…`, `gfdl` y el texto vacío.
- `limpiarUrlFoto(u: string): string | null`: acepta solo `https:` con host `thumb.wikimedia.org` o `upload.wikimedia.org` y devuelve `origin + pathname`, sin query ni hash.
- `debeGuardar(estadoHttp: number): boolean`: `true` solo con 200.

- [ ] **Paso 1: escribir las pruebas que deben fallar.** Usa fixtures recortados de la respuesta real que se vio el 05-12: Metallica tiene `thumburl` en `https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Metallica_March_2024.jpg/500px-Metallica_March_2024.jpg?utm_source=…`, `Artist` con un `<a …>Library of Congress Life</a>`, `License` `cc0` y `LicenseShortName` `CC0`. Las pruebas:
  - `leerSparql` con dos mbids y uno de ellos con dos imágenes: sale una sola entrada por mbid y el título es el menor, descodificado (`File:Metallica March 2024.jpg`).
  - `leerSparql` con algo que no es un objeto, o sin `results`: un `Map` vacío.
  - `leerImageinfo` con el fixture de Metallica:
    - `url` sin query, en `thumb.wikimedia.org`;
    - `autor` `'Library of Congress Life'`;
    - `licencia` `'CC0'`;
    - `paginaUrl` `'https://commons.wikimedia.org/wiki/File:Metallica_March_2024.jpg'`.
  - `leerImageinfo` con una página `missing: true`: `null` para ese título.
  - `leerImageinfo` con `License` `cc-by-sa-4.0` y `Artist` vacío: `null`, porque falta el autor.
  - `leerImageinfo` con `License` `cc-by-nc-2.0`: `null`.
  - `leerImageinfo` con un título normalizado (`from` con guiones bajos): se encuentra por el título pedido.
  - `textoPlano('<script>alert(1)</script>Ana &amp; Luis', 120)`: `'alert(1)Ana & Luis'`. Sin `<`, y las etiquetas fuera.
  - `textoPlano('x'.repeat(5000), 120).length === 120`.
  - `limpiarUrlFoto('https://example.com/a.jpg') === null`, `limpiarUrlFoto('http://upload.wikimedia.org/a.jpg') === null` y `limpiarUrlFoto('https://upload.wikimedia.org/a.jpg?x=1') === 'https://upload.wikimedia.org/a.jpg'`.
  - `licenciaAceptada` con `cc0`, `pd-old-70`, `cc-by-4.0`, `cc-by-sa-3.0-de`, `cc-by-nc-sa-4.0`, `gfdl` y `''`: los resultados esperados de arriba.
  - `consultaSparql(['a74b1b7f-71a5-4011-9441-d0b5e4122711'])` contiene `wdt:P434` y el mbid entre comillas.

- [ ] **Paso 2:** `cd app && npm test` → falla, porque el módulo no existe.
- [ ] **Paso 3: implementar `wikimedia.ts`.** Sin imports de red: solo funciones puras y constantes.
- [ ] **Paso 4:** `cd app && npm test` → todo en verde, también las pruebas que ya había.
- [ ] **Paso 5: commit.** `feat: lectura y limpieza de Wikidata y Commons`

### Task 3: Edge Function `fotos-artistas`

**Archivos:**
- Crear: `supabase/functions/fotos-artistas/index.ts`
- Modificar: `supabase/config.toml`, solo si `setlistfm-proxy` tiene ahí una sección propia; en ese caso, una igual para `fotos-artistas`.

**Interfaces:**
- **Usa** todo lo de `wikimedia.ts` (tarea 2) y la tabla de la tarea 1.
- **Deja:** `POST` con cuerpo `{ "mbids": string[] }`. Entre 1 y `MAX_MBIDS` mbids, uuid en minúsculas y sin repetidos; el objeto es estricto. Respuesta 200 `{ fotos: { mbid, foto: FotoLimpia | null }[], incompleto: boolean }`.

- [ ] **Paso 1: estructura.** Copia de `setlistfm-proxy/index.ts`, sin compartir código, para no tener que volver a desplegar el proxy:
  - los mismos `cabecerasCors` y `respuesta`;
  - `OPTIONS` → 204; un método que no sea `POST` → 405; otro origen → 403;
  - sesión con `auth.getUser`, o 401;
  - cuerpo de 2048 bytes como máximo, o 413;
  - zod, o 400;
  - `consumir_limite`, o 429.
  - La configuración que hace falta es `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `ALLOWED_ORIGINS`. No hay ningún secreto nuevo.
- [ ] **Paso 2: flujo.**
  1. Lee de `fotos_artistas` (cliente con el JWT de la usuaria) las filas de esos mbids.
  2. Separa los mbids frescos de los pendientes. Un mbid está pendiente si no tiene fila, si tiene foto y `consultada_en` tiene más de 90 días, o si es «sin foto» y tiene más de 30.
  3. Si no hay ninguno pendiente, responde con la caché.
  4. Llamada 1: `GET https://query.wikidata.org/sparql?format=json&query=…` con `User-Agent`, `Accept: application/sparql-results+json` y `Accept-Encoding: gzip`, y `AbortSignal.timeout(8000)`.
  5. Llamada 2, **solo después** de la 1 y solo si hay títulos: `GET urlImageinfo(títulos)` a Commons, con las mismas cabeceras.
  6. Si alguna llamada no da 200 o falla, no hace upsert y responde con la caché e `incompleto: true`.
  7. Si todo va bien, hace upsert de una fila por mbid pendiente (`onConflict: 'user_id,artista_mbid'`, `consultada_en: now`): la foto, o la fila «sin foto» si el mbid no estaba en Wikidata, no tenía foto o su licencia no se acepta. Responde con la caché más lo nuevo.
- [ ] **Paso 3: logs.** Solo un texto fijo con el estado HTTP, por ejemplo `console.error('fotos-artistas', 'wikidata', 429)`. Nunca mbids, tokens ni cuerpos.
- [ ] **Paso 4:** `cd app && npm run typecheck && npm test` → en verde. Sin `deno` local, se revisa a mano frente a `setlistfm-proxy`.
- [ ] **Paso 5: commit.** `feat: Edge Function fotos-artistas`

### Task 4: Datos y estado de la app

**Archivos:**
- Crear: `app/src/lib/fotos.ts` y `app/src/lib/fotos.test.ts`
- Modificar:
  - `app/src/datos/tipos.ts`: `Concierto.artistaMbid?: string`;
  - `app/src/lib/conciertos.ts`: `FilaConciertoBD.artista_mbid` y su lectura en `aConcierto`;
  - `app/src/lib/datos.ts`: `artista_mbid` en `COLUMNAS_CONCIERTO`, `leerFotos()` y `pedirFotos()`;
  - `app/src/state/Historia.tsx`: `fotos` en el contexto.

**Interfaces que deja:**
- En `lib/fotos.ts`, puras:
  - `type FotoArtistaDatos = FotoLimpia & { artista?: string }`. Es la misma forma que `FotoLimpia`, redefinida aquí porque la app no importa de `supabase/`.
  - `aFotoDeFila(f: unknown): { mbid: string; foto: FotoLimpia | null; consultadaEn: string } | null`: lee una fila de la tabla y descarta lo mal formado. Revalida la URL con la misma regla que la tabla.
  - `aFotosDeFuncion(v: unknown): { mbid: string; foto: FotoLimpia | null }[]`
  - `mbidsPendientes(mbids: string[], cache: Map<string, { foto: FotoLimpia | null; consultadaEn: string }>, ahora: Date): string[]`: únicos, con los mismos 90 y 30 días que la función.
  - `trozos<T>(xs: T[], n: number): T[][]`
- En `lib/datos.ts`:
  - `leerFotos(): Promise<Map<string, { foto: FotoLimpia | null; consultadaEn: string }>>`
  - `pedirFotos(mbids: string[]): Promise<{ mbid: string; foto: FotoLimpia | null }[]>`: llama a `supabase.functions.invoke('fotos-artistas', { body: { mbids } })` y, si falla, devuelve `[]`.
- En `useHistoria()`: `fotoDe(mbid?: string): FotoLimpia | undefined` y `fotos: { artista: string; foto: FotoLimpia }[]` (una por mbid con foto, para Créditos).

- [ ] **Paso 1: pruebas que deben fallar en `fotos.test.ts`.**
  - `mbidsPendientes`:
    - un mbid sin fila está pendiente;
    - una foto de hace 10 días no lo está, y una de hace 91 sí;
    - un «sin foto» de hace 29 días no lo está, y uno de hace 31 sí;
    - los repetidos salen una sola vez.
  - `aFotoDeFila` con una URL `https://example.com/x.jpg` → `null`.
  - `aFotosDeFuncion` con basura (`null`, `{}` o `[{ mbid: 3 }]`) → `[]`.
  - `trozos([1, 2, 3], 2)` → `[[1, 2], [3]]`.
  - `aConcierto` con `artista_mbid` → `artistaMbid`, y sin él → `undefined`. Va en `conciertos.test.ts`.
- [ ] **Paso 2:** `npm test` → falla.
- [ ] **Paso 3: implementar.** En `Historia.recargar`, después de `leerHistoria()`:
  1. lee `leerFotos()`;
  2. calcula los pendientes con los mbids de **todos** los conciertos, también los próximos;
  3. los pide con `pedirFotos` en trozos de 10, **uno detrás de otro**;
  4. une los resultados.

  Las fotos no bloquean `cargando`: la historia se pinta primero y las fotos llegan después. Un fallo de fotos no toca `error`.
- [ ] **Paso 4:** `npm run typecheck && npm test` → en verde.
- [ ] **Paso 5: commit.** `feat: caché de fotos en la app`

### Task 5: Pantallas — foto, crédito y Créditos

**Archivos:**
- Modificar:
  - `app/src/components/FotoArtista.tsx`: prop `foto?: FotoLimpia` en lugar de `uri`; con `onError` vuelve a las iniciales;
  - `app/src/components/FilaConcierto.tsx`: `foto={fotoDe(concierto.artistaMbid)}`;
  - `app/src/app/concierto/[id].tsx`: la foto y `<CreditoFoto>` debajo;
  - `app/src/app/index.tsx`: pie de créditos;
  - `app/src/app/_layout.tsx`: `<Stack.Screen name="creditos" />` dentro de `Stack.Protected`.
- Crear: `app/src/components/CreditoFoto.tsx` y `app/src/app/creditos.tsx`.

- [ ] **Paso 1: `FotoArtista`.**
  - Con `foto`, `<Image source={{ uri: foto.url }} resizeMode="cover" accessibilityLabel={`Foto de ${artista}`} onError={…}>`. Si la carga falla, guarda el error en un estado y pinta el hueco de las iniciales.
  - `FilaFestival` sigue sin foto.
- [ ] **Paso 2: `CreditoFoto({ foto })`.**
  - Una línea en Archivo de 12 px, color `COLORES.muted`: `Foto: {autor ?? 'autor desconocido'} · {licencia} · Wikimedia Commons`.
  - Es un enlace, como `Atribucion.tsx`: `Pressable` con `accessibilityRole="link"` y `minHeight: MEDIDAS.tactil`, que abre `paginaUrl`. Si hay `licenciaUrl`, un segundo enlace «Licencia» la abre.
  - `Linking.openURL` solo si la URL empieza por `https://`, o `http://creativecommons.org` en el caso de `licenciaUrl`.
- [ ] **Paso 3: pie de Inicio.** Solo si `fotos.length > 0`: un enlace «Fotos de Wikimedia Commons · Créditos» con el mismo estilo, al final de la historia, que lleva a `/creditos`.
- [ ] **Paso 4: pantalla `/creditos`.**
  - `<Pantalla>`, `<Cabecera />` y el título «CRÉDITOS DE LAS FOTOS», con el estilo de las demás pantallas.
  - Debajo, una fila por foto ordenada por artista: el nombre del artista en Big Shoulders y `<CreditoFoto>`.
  - Al final, la nota «Datos de Wikidata (CC0)».
- [ ] **Paso 5: comprobación.**
  - `npm run typecheck && npm test` → en verde.
  - En el servidor que ya corre en http://localhost:8085 (no arranques otro): sin fotos en caché, todo sigue con iniciales y no hay errores en la consola.
- [ ] **Paso 6: commit.** `feat: fotos de artistas en ficha, filas y créditos`

### Task 6: Documentación

**Archivos:** `PLAN.md` (filas 3.5 y 8), `DISENO.md` y la spec, §10.

- [ ] **Paso 1: actualizar los documentos.**
  - Fila 3.5 de `PLAN.md` marcada con ✅ y un resumen de lo hecho, con el estilo de la fila 3: migración, función, caché de 90 y 30 días, licencias, User-Agent y pantalla Créditos.
  - Fila 8: `img-src` con **`https://upload.wikimedia.org` y `https://thumb.wikimedia.org`**. Las miniaturas que da Commons están en `thumb`.
  - `DISENO.md` y spec §10: la línea de crédito en la ficha y la pantalla Créditos.
  - `CLAUDE.md` **no** se toca: decide Ale.
- [ ] **Paso 2: commit.** `docs: fase 3.5 fotos de artistas`

---

## Después de las tareas (con Ale; cada paso necesita su permiso)

1. **Ensayo:** Ale pega la migración en el SQL Editor entre `begin;` y `rollback;`. Después ejecuta `supabase/tests/rls.sql` con la migración dentro del ensayo, o tras aplicarla, y debe dar «RLS OK».
2. **Base de datos:** `npx --prefix app supabase db push --remote --yes`, y de nuevo `rls.sql` → «RLS OK».
3. **Función:** `npx --prefix app supabase functions deploy fotos-artistas --yes`. No hacen falta secretos nuevos; `ALLOWED_ORIGINS` es de todo el proyecto.
4. **Navegador** (http://localhost:8085):
   - un concierto guardado desde setlist.fm muestra la foto en Inicio y en la ficha, con el crédito;
   - uno sin mbid sigue con las iniciales;
   - la pantalla Créditos lista las fotos;
   - el bundle no contiene `query.wikidata.org` ni `commons.wikimedia.org/w/api.php`.
