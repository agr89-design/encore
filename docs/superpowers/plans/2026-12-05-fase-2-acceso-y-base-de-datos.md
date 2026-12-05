# Fase 2 · Acceso y base de datos — plan de construcción

> **Para agentes:** SUB-SKILL OBLIGATORIA: usa superpowers:subagent-driven-development (recomendada) o superpowers:executing-plans para ejecutar este plan tarea a tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** que solo Ale pueda entrar en Encore con un código de 6 dígitos al email, y que la base de datos de Supabase tenga las tablas de conciertos, festivales, acompañantes y setlists protegidas con RLS y probadas.

**Arquitectura:** el cliente usa `@supabase/supabase-js` con la clave publicable; la sesión se guarda en SecureStore (móvil) o en `localStorage` (web). Un proveedor de sesión en `_layout.tsx` decide la pila: sin sesión solo existe `acceso`. La migración crea las tablas con `user_id = auth.uid()`, RLS, grants explícitos, claves foráneas compuestas `(id, user_id)` para que nadie enlace filas ajenas, checks de longitud y topes de filas por trigger. `supabase/tests/rls.sql` lo prueba en una transacción con `ROLLBACK`.

**Stack:** Expo 58 (React Native + web), expo-router, `@supabase/supabase-js` 2.119.0, `expo-secure-store` 58.0.3, CLI `supabase` 3.1.0, Postgres 17 en Supabase.

**Spec:** `docs/superpowers/specs/2026-11-28-encore-design.md` (sección 5, modelo de datos) · `DISENO.md` (estética) · `PLAN.md` (fila de la fase 2). Patrón de referencia: `../Butaca` (`app/src/lib/supabase.ts`, `almacenSeguro.ts`, `env.ts`, `app/acceso.tsx`, `supabase/tests/rls.sql`).

## Restricciones globales

- Idioma de la app, de los comentarios y de los mensajes de commit: **español**.
- **Ninguna clave secreta en el cliente.** En la app solo `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_KEY` (publicable, `sb_publishable_…`). Nunca `service_role` ni `sb_secret_…`. `env` se niega a arrancar si la ve.
- Ale escribe las claves en `app/.env` ella misma; **nunca se piden en el chat**. `app/.env.example` solo lleva nombres y valores de ejemplo.
- Registro cerrado: `enable_signup = false` y `shouldCreateUser: false`. Código de **6 dígitos**, caduca en **600 s**.
- **RLS en todas las tablas**, `revoke all … from anon, authenticated` y solo `grant select, insert, update, delete … to authenticated`.
- Valoración: de **0,5 a 5 en medias estrellas** (`numeric(2,1)`), opcional.
- Dependencias con versión exacta (sin `^`), `npm audit` limpio (script `npm run audit`).
- Imports locales con extensión `.ts`/`.tsx`, como en la fase 1. La lógica pura va en `src/lib` con test `*.test.ts` (se ejecutan con `npm test` desde `app/`).
- Estética: `DISENO.md` (negro `#0D0D0D`, blanco roto `#F5F1E8`, naranja `#FF5A3C` con texto negro encima, Big Shoulders Display en mayúsculas para títulos, Archivo para texto, botones de esquinas de 2 px). Usar los componentes de `src/components/ui.tsx` y `theme/tokens.ts`.
- Las pantallas siguen con los datos de ejemplo: **nada de leer ni guardar conciertos reales** (eso es la fase 3).
- Un commit por tarea; el hook `.githooks/pre-commit` (gitleaks, tipos, tests, audit) tiene que pasar. **Sin push.**

## Foco de revisión

1. **Una cuenta enlaza filas de otra.** B inserta una canción, un acompañante o un concierto apuntando a un `concierto_id`/`festival_id`/`acompanante_id` de A con su propio `user_id`: las claves foráneas se comprueban sin RLS, así que solo una FK compuesta `(id, user_id)` lo impide. Se espera `foreign_key_violation`. → casos en `rls.sql` (Tarea 3).
2. **Valoraciones fuera de rango o sin media estrella** (`5.5`, `0`, `3.3`): la base las rechaza; `4.5` se acepta. En la app, `estrellas(7)` no pinta más de 5. → `rls.sql` (Tarea 3) y `fechas.test.ts` (Tarea 1).
3. **Email con mayúsculas o espacios, o código pegado con espacios/guiones** («123 456»): se normaliza antes de llamar a Supabase; y el mensaje tras pedir el código es el mismo exista o no el email. → `acceso.test.ts` (Tarea 5).
4. **Arrancar sin `.env` o con una clave secreta pegada por error**: la app no arranca y dice qué revisar, sin mostrar el valor. → `configuracion.test.ts` (Tarea 2).
5. **Borrar un festival con conciertos**: los conciertos se quedan (con `festival_id` a nulo) y siguen siendo de su dueña; borrar un concierto se lleva sus canciones y sus acompañantes enlazados, pero no a las personas. → `rls.sql` (Tarea 3).

---

### Tarea 1: Pendientes de la fase 1 en `lib`

**Archivos:**
- Crear: `app/src/lib/pantallas.ts`, `app/src/lib/pantallas.test.ts`
- Modificar: `app/src/lib/fechas.ts` (`estrellas`, `textoValoracion`), `app/src/lib/fechas.test.ts`
- Modificar: `app/src/lib/estadisticas.ts:46` (`localeCompare(…, 'es')`), `app/src/lib/estadisticas.test.ts`
- Modificar: `app/src/app/estadisticas/anio.tsx:18,38`, `app/src/app/index.tsx:24-27`

**Interfaces:**
- Produce:
  - `aniosConHistoria(conciertos: Concierto[], hoy: Fecha): number[]` — años con algún concierto hasta el año de `hoy`, sin repetir, de más reciente a más antiguo.
  - `anioInicial(anios: number[], hoy: Fecha): number` — `anios[0]` o, si no hay, el año de `hoy`.
  - `proximosOrdenados(proximos: Proximo[]): Proximo[]` — copia ordenada por fecha ascendente (no muta).
  - `primerAnio(historia: { anio: number }[]): number | undefined` — el año más antiguo de `historiaPorAnio` (último elemento).

- [ ] **Paso 1: tests que fallan.**

```ts
// pantallas.test.ts
test('aniosConHistoria: únicos, sin futuros, de más reciente a más antiguo', () => {
  const c = (fecha: string) => ({ ...base, id: fecha, fecha });
  assert.deepEqual(aniosConHistoria([c('2024-05-01'), c('2026-01-01'), c('2024-09-09'), c('2027-03-01')], '2026-12-05'), [2026, 2024]);
  assert.deepEqual(aniosConHistoria([], '2026-12-05'), []);
});
test('anioInicial: el más reciente o el de hoy', () => {
  assert.equal(anioInicial([2025, 2019], '2026-12-05'), 2025);
  assert.equal(anioInicial([], '2026-12-05'), 2026);
});
test('proximosOrdenados ordena por fecha sin mutar', () => {
  const lista = [p('2027-03-01'), p('2026-12-20')];
  assert.deepEqual(proximosOrdenados(lista).map((x) => x.fecha), ['2026-12-20', '2027-03-01']);
  assert.equal(lista[0].fecha, '2027-03-01');
});
test('primerAnio', () => {
  assert.equal(primerAnio([{ anio: 2026 }, { anio: 2010 }]), 2010);
  assert.equal(primerAnio([]), undefined);
});

// fechas.test.ts
test('estrellas no pasa de 5 ni baja de 0', () => {
  assert.equal(estrellas(7), '★★★★★');
  assert.equal(estrellas(-1), '☆☆☆☆☆');
  assert.equal(estrellas(4.5), '★★★★☆'); // la media estrella se dibuja en la fase 5
});
test('textoValoracion con medias estrellas', () => {
  assert.equal(textoValoracion(4.5), '4,5 de 5');
  assert.equal(textoValoracion(4), '4 de 5');
});

// estadisticas.test.ts
test('ranking desempata con orden español (ñ va tras n)', () => {
  const r = ranking(['Ñaco', 'Nz'], (x) => x, 5);
  assert.deepEqual(r.map((e) => e.nombre), ['Nz', 'Ñaco']);
});
```

(`base` y `p` son objetos `Concierto`/`Proximo` mínimos definidos en el propio test.)

- [ ] **Paso 2:** `npm test` (en `app/`) → fallan los nuevos.
- [ ] **Paso 3:** implementar las cuatro funciones en `pantallas.ts`; en `estrellas`, acotar a `[0, 5]` y redondear hacia abajo; en `textoValoracion`, coma decimal; en `ranking`, `a.nombre.localeCompare(b.nombre, 'es')`. Usarlas en `anio.tsx` (sustituye `ANIOS` y el estado inicial) e `index.tsx` (sustituye el `useMemo` de próximos y el cálculo de `primerAnio`).
- [ ] **Paso 4:** `npm test` y `npm run typecheck` → en verde.
- [ ] **Paso 5: commit** `refactor: años y próximos en lib, estrellas acotadas y orden en español`.

---

### Tarea 2: Dependencias y configuración

**Archivos:**
- Modificar: `app/package.json`, `app/package-lock.json`
- Crear: `app/.env.example`, `app/src/lib/configuracion.ts`, `app/src/lib/configuracion.test.ts`
- Crear (con `npx --prefix app supabase init` desde la raíz): `supabase/config.toml`, `supabase/.gitignore`
- Modificar: `.gitignore` (añadir `supabase/.temp/` por si acaso)

**Interfaces:**
- Produce: `validarConfiguracion(url: string | undefined, clave: string | undefined): { supabaseUrl: string; supabaseKey: string }` — lanza `Error` con un mensaje en español que **no incluye el valor** recibido.

- [ ] **Paso 1: instalar** (en `app/`): `npm install --save-exact @supabase/supabase-js@2.119.0 expo-secure-store@58.0.3` y `npm install --save-exact --save-dev supabase@3.1.0`. Comprobar con `npx expo install --check` que `expo-secure-store` es la versión que espera Expo 58 (si propone otra, usar esa y decirlo en el informe). `npm run audit` → limpio.
- [ ] **Paso 2: tests que fallan** en `configuracion.test.ts`:

```ts
const URL_OK = 'https://abcdefghijklmnopqrst.supabase.co';
test('acepta URL de proyecto y clave publicable', () => {
  assert.deepEqual(validarConfiguracion(URL_OK, 'sb_publishable_abc'), { supabaseUrl: URL_OK, supabaseKey: 'sb_publishable_abc' });
});
test('falta una variable → nombra la variable y app/.env', () => {
  assert.throws(() => validarConfiguracion(undefined, 'sb_publishable_abc'), /EXPO_PUBLIC_SUPABASE_URL.*app\/\.env/);
  assert.throws(() => validarConfiguracion(URL_OK, ''), /EXPO_PUBLIC_SUPABASE_KEY/);
});
test('URL que no es de un proyecto de Supabase', () => {
  assert.throws(() => validarConfiguracion('http://abcdefghijklmnopqrst.supabase.co', 'sb_publishable_abc'), /https:\/\/<proyecto>\.supabase\.co/);
  assert.throws(() => validarConfiguracion('https://evil.example.com', 'sb_publishable_abc'));
});
test('rechaza claves secretas sin mostrarlas', () => {
  for (const clave of ['sb_secret_XYZ123', 'eyJ…service_role…', 'cualquier_otra']) {
    assert.throws(() => validarConfiguracion(URL_OK, clave), (e: Error) => /PUBLICABLE/.test(e.message) && !e.message.includes(clave));
  }
});
```

- [ ] **Paso 3:** implementar `validarConfiguracion` (mismas reglas que `../Butaca/app/src/lib/env.ts`: URL `^https://[a-z0-9]{20}\.supabase\.co$`, clave que empieza por `sb_publishable_` y no contiene `sb_secret_` ni `service_role`).
- [ ] **Paso 4:** `app/.env.example` con el comentario de Butaca (solo valores públicos; nunca `sb_secret_`/`service_role`, contraseña de la base de datos ni claves de setlist.fm o Anthropic) y `EXPO_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co`, `EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_xxx`. Comprobar con `git check-ignore app/.env` que `.env` queda fuera.
- [ ] **Paso 5:** `npx --prefix app supabase init` en la raíz (sin generar ajustes de VS Code). En `supabase/config.toml`: `project_id = "encore"`, `[auth] enable_signup = false`, `[auth.email] otp_length = 6`, `otp_expiry = 600`, `enable_confirmations = false`. (Es la referencia local; el proyecto remoto se configura en el panel en la Tarea 6.)
- [ ] **Paso 6:** `npm test`, `npm run typecheck` → en verde.
- [ ] **Paso 7: commit** `chore: supabase-js, secure-store, CLI de supabase y validación de la configuración`.

---

### Tarea 3: Migración con RLS y su prueba

**Archivos:**
- Crear: `supabase/migrations/20261205100000_esquema_inicial.sql`
- Crear: `supabase/tests/rls.sql`

**Interfaces:**
- Produce (esquema `public`; todas con `id uuid primary key default gen_random_uuid()` salvo las puente, `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, `created_at`/`updated_at timestamptz not null default now()` y `unique (id, user_id)` en las que son destino de FK):

| Tabla | Columnas propias | Checks |
| --- | --- | --- |
| `festivales` | `nombre text`, `ciudad text`, `inicio date`, `fin date`, `valoracion numeric(2,1)`, `nota text` | nombre 1–200 tras `btrim`, ciudad ≤ 120, `fin >= inicio`, `fin - inicio <= 14`, fechas entre 1950-01-01 y 2100-12-31, nota ≤ 2000 |
| `conciertos` | `artista text`, `fecha date`, `sala text`, `ciudad text`, `pais text`, `estado text default 'asistido'`, `valoracion numeric(2,1)`, `favorito boolean default false`, `nota text`, `festival_id uuid`, `setlistfm_id text`, `emparejado text default 'no'` | artista 1–200, sala ≤ 200, ciudad ≤ 120, país ≤ 80, nota ≤ 2000, `estado in ('asistido','proximo','no_asistido')`, `emparejado in ('si','no','revisar')`, `setlistfm_id ~ '^[0-9a-f]{4,16}$'`, fecha entre 1950-01-01 y 2100-12-31; `unique (user_id, setlistfm_id)` |
| `acompanantes` | `nombre text` | 1–80 tras `btrim`; índice único `(user_id, lower(btrim(nombre)))` |
| `concierto_acompanantes` | `concierto_id uuid`, `acompanante_id uuid`, `user_id` | PK `(concierto_id, acompanante_id)` |
| `festival_acompanantes` | `festival_id uuid`, `acompanante_id uuid`, `user_id` | PK `(festival_id, acompanante_id)` |
| `canciones` | `concierto_id uuid`, `posicion smallint`, `titulo text`, `en_encore boolean default false`, `favorita boolean default false` | posición 1–150, título 1–300; `unique (concierto_id, posicion)` |

  - Valoración (en `festivales` y `conciertos`): `valoracion is null or (valoracion between 0.5 and 5 and valoracion * 2 = trunc(valoracion * 2))`.
  - Claves foráneas compuestas: `(festival_id, user_id) → festivales(id, user_id) on delete set null (festival_id)`; `(concierto_id, user_id) → conciertos(id, user_id) on delete cascade` en `canciones` y `concierto_acompanantes`; `(acompanante_id, user_id) → acompanantes(id, user_id) on delete cascade` en las dos puente; `(festival_id, user_id) → festivales(id, user_id) on delete cascade` en `festival_acompanantes`.
  - Topes (triggers `before insert`, `security invoker`, `set search_path = ''`, `raise exception` con mensaje en español): por cuenta, `conciertos` 3000, `festivales` 500, `acompanantes` 500; por concierto, `canciones` 150 y `concierto_acompanantes` 30; por festival, `festival_acompanantes` 30. Una función genérica `public.tope_por_cuenta()` (lee el máximo de `TG_ARGV[0]` y la tabla de `TG_TABLE_NAME` con `format('%I')`) y otra `public.tope_por_padre()` (columna padre en `TG_ARGV[0]`, máximo en `TG_ARGV[1]`).
  - `public.touch_updated_at()` como en Butaca, con trigger `before update` en las cuatro tablas con `updated_at`. `revoke all on function … from public, anon, authenticated` para las tres funciones.
  - Índices: `conciertos (user_id, fecha desc)`, `conciertos (festival_id)`, `canciones (concierto_id, posicion)`, `concierto_acompanantes (acompanante_id)`.
  - Por tabla: `enable row level security`, `revoke all … from anon, authenticated`, `grant select, insert, update, delete … to authenticated` y una política `for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)`.

- [ ] **Paso 1: escribir `rls.sql`** con el patrón de `../Butaca/supabase/tests/rls.sql` (cabecera explicando cómo ejecutarla, `begin`, usuarios A `…0a`, B `…0b` y C `…0c` en `auth.users`, tabla temporal `resultado`, `set local role authenticated` + `request.jwt.claims`, bloque final que lanza `FALLO: …` y termina con `raise notice 'RLS OK'`, `rollback`). Casos:
  - **A crea**: 1 festival, 2 conciertos (uno dentro del festival, valoración 4.5), 2 acompañantes, sus enlaces con concierto y festival, 3 canciones. «A ve lo suyo» en cada tabla con su número exacto.
  - **Checks como A** (cada uno en `begin … exception when check_violation`): valoración `5.5`, `0` y `3.3` rechazadas; artista vacío (`'  '`) rechazado; `estado = 'otro'` rechazado; festival con `fin < inicio` rechazado.
  - **Tope como A**: `insert … select from generate_series(1, 2998)` para llegar a 3000 conciertos; el siguiente falla (`raise_exception`).
  - **Sesión B**, en las 6 tablas: ve 0 filas de A; `update` y `delete` sobre filas de A afectan a 0 filas; `insert` con `user_id` de A → `insufficient_privilege`.
  - **B enlaza filas de A con su propio `user_id`** → `foreign_key_violation`: canción en un concierto de A, concierto de B en el festival de A, enlace de su concierto con un acompañante de A, enlace de su festival con un acompañante de A.
  - **anon**: `select` en cada tabla → `insufficient_privilege`.
  - **Cascadas, como A**: borrar el festival deja su concierto con `festival_id` nulo (y `user_id` intacto); borrar un concierto se lleva sus canciones y enlaces pero no los acompañantes.
  - Al final, comprobar que los datos de A siguen intactos (artista, valoración 4.5, número de canciones).
- [ ] **Paso 2: escribir la migración** con la cabecera de comentario de Butaca (qué crea y el principio de RLS).
- [ ] **Paso 3: comprobar sintaxis sin base de datos remota:** revisar a mano contra el patrón; la prueba real es el ensayo de la Tarea 6. (No hay Docker en este equipo: no se usa `supabase start`.)
- [ ] **Paso 4: commit** `feat: esquema inicial con RLS y prueba de aislamiento entre cuentas`.

---

### Tarea 4: Cliente de Supabase y sesión

**Archivos:**
- Crear: `app/src/lib/env.ts` (llama a `validarConfiguracion(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_KEY)`, escritas literalmente para que Expo las sustituya; exporta `ENV`)
- Crear: `app/src/lib/almacenSeguro.ts` (copia del de Butaca: troceo a 1800, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`)
- Crear: `app/src/lib/supabase.ts` (como Butaca: `storage` = `almacenSeguro` fuera de web y `undefined` en web, `persistSession`, `autoRefreshToken`, `detectSessionInUrl: false`, `flowType: 'pkce'`, refresco solo en primer plano)
- Crear: `app/src/state/Sesion.tsx`

**Interfaces:**
- Consume: `validarConfiguracion` (Tarea 2).
- Produce:
  - `supabase` (cliente).
  - `SesionProvider({ children })` y `useSesion(): { sesion: Session | null; lista: boolean; email: string | null; cerrarSesion(): Promise<void> }` — `lista` pasa a `true` tras el primer `getSession()`; se mantiene al día con `onAuthStateChange` (y se desuscribe al desmontar).

- [ ] **Paso 1:** escribir los cuatro archivos. Sin tests propios: son envoltorios de librerías que no corren en `node --test`; la validación ya está probada en la Tarea 2.
- [ ] **Paso 2:** `npm run typecheck` y `npm test` → en verde.
- [ ] **Paso 3: commit** `feat: cliente de Supabase con sesión en SecureStore`.

---

### Tarea 5: Pantalla Acceso, rutas protegidas y cerrar sesión

**Archivos:**
- Crear: `app/src/lib/acceso.ts`, `app/src/lib/acceso.test.ts`
- Crear: `app/src/app/acceso.tsx`
- Modificar: `app/src/app/_layout.tsx` (envolver en `SesionProvider`; con `lista === false`, la vista negra de carga; `Stack.Protected guard={!!sesion}` con todas las rutas actuales y `Stack.Protected guard={!sesion}` con `acceso`, como Butaca)
- Modificar: `app/src/app/perfil.tsx` (la fila «Tu email» muestra `email` de `useSesion`; botón secundario «Cerrar sesión»)

**Interfaces:**
- Consume: `supabase`, `useSesion` (Tarea 4).
- Produce (`acceso.ts`):
  - `normalizarEmail(texto: string): string | null` — `trim` + minúsculas; `null` si no encaja con `^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$` o pasa de 254.
  - `limpiarCodigo(texto: string): string` — solo dígitos, como mucho 6.
  - `codigoCompleto(codigo: string): boolean` — exactamente 6 dígitos.
  - `MENSAJES` con el texto exacto: `emailInvalido: 'Revisa el email.'`, `codigoEnviado: 'Si este email tiene acceso, te llegará un código de 6 dígitos. Caduca en 10 minutos.'`, `demasiados: 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.'`, `codigoIncompleto: 'El código tiene 6 dígitos.'`, `codigoMalo: 'Código incorrecto o caducado.'`, `sinConexion: 'No hay conexión. Prueba otra vez.'`.
  - `mensajeAlPedir(error: { status?: number } | null): string` — 429 → `demasiados`; sin `status` (fallo de red) → `sinConexion`; cualquier otro caso, con o sin error → `codigoEnviado` (no revela si el email existe).

- [ ] **Paso 1: tests que fallan:**

```ts
test('normalizarEmail', () => {
  assert.equal(normalizarEmail('  Ale@Correo.ES '), 'ale@correo.es');
  assert.equal(normalizarEmail('sin-arroba'), null);
  assert.equal(normalizarEmail('a b@c.es'), null);
  assert.equal(normalizarEmail(`${'a'.repeat(250)}@c.es`), null);
});
test('limpiarCodigo y codigoCompleto', () => {
  assert.equal(limpiarCodigo('123 456'), '123456');
  assert.equal(limpiarCodigo('12-34-56-78'), '123456');
  assert.equal(codigoCompleto('12345'), false);
  assert.equal(codigoCompleto('123456'), true);
});
test('mensajeAlPedir no revela si el email existe', () => {
  assert.equal(mensajeAlPedir(null), MENSAJES.codigoEnviado);
  assert.equal(mensajeAlPedir({ status: 400 }), MENSAJES.codigoEnviado);
  assert.equal(mensajeAlPedir({ status: 422 }), MENSAJES.codigoEnviado);
  assert.equal(mensajeAlPedir({ status: 429 }), MENSAJES.demasiados);
  assert.equal(mensajeAlPedir({}), MENSAJES.sinConexion);
});
```

- [ ] **Paso 2:** `npm test` → fallan. **Paso 3:** implementar `acceso.ts`. **Paso 4:** `npm test` → en verde.
- [ ] **Paso 5: `acceso.tsx`**, con la lógica de `../Butaca/app/src/app/acceso.tsx` (`signInWithOtp` con `shouldCreateUser: false`; `verifyOtp` con `type: 'email'`; pasos email → código; «Cambiar de email») y la estética de `DISENO.md`: `IconoApilado` arriba, etiqueta «ACCESO PRIVADO», título «ENCORE» en Big Shoulders 60 px, texto «Entra con tu email. Sin contraseñas: te mando un código.», campos con fondo `surface`, borde 2 px `line2`, esquinas 2 px, 52 px de alto, etiqueta visible vinculada con `accessibilityLabelledBy`; código con `letterSpacing: 6`, `autoComplete="one-time-code"`; botón principal naranja «ENVIARME UN CÓDIGO» / «ENTRAR»; secundario «CAMBIAR DE EMAIL»; mensaje con `accessibilityLiveRegion="polite"`; `ActivityIndicator` naranja mientras espera. Sin barra inferior.
- [ ] **Paso 6:** `_layout.tsx` y `perfil.tsx`.
- [ ] **Paso 7:** `npm run typecheck` y `npm test` → en verde. Sin `.env` todavía, la app no arranca con el error de `validarConfiguracion`: es lo esperado hasta la Tarea 6.
- [ ] **Paso 8: commit** `feat: pantalla de acceso con código y rutas protegidas`.

---

### Tarea 6: Puesta en marcha con Ale (la hace la sesión principal, no un subagente)

**Archivos:** `PLAN.md` (fase 2 marcada como hecha, con fecha y lo aplicado), `DISENO.md` si cambia algo de la pantalla.

- [ ] **Paso 1: panel de Supabase (lo hace Ale, guiada paso a paso):**
  - *Authentication → Sign In / Providers*: desactivar «Allow new users to sign up»; en Email, longitud del OTP 6 y caducidad 600 s.
  - *Authentication → Emails → Magic link*: que la plantilla muestre `{{ .Token }}` (el código) en lugar del enlace. Asunto: «Tu código de Encore».
  - *Authentication → Users → Add user → Create new user*: su email, «Auto Confirm User» marcado. Si pide contraseña, una larga y aleatoria de su gestor (no se usa).
  - *Project Settings → API Keys*: copiar la URL y la clave **publicable** y escribirlas ella en `app/.env` (desde `.env.example`). No se pegan en el chat.
- [ ] **Paso 2: CLI (Ale escribe login y contraseña de la base de datos):** `npx --prefix app supabase login` y `npx --prefix app supabase link --project-ref <ref>` desde la raíz.
- [ ] **Paso 3: ensayo.** Preparar en el scratchpad (no en el repo) un archivo que sea `begin;` + la migración + `rls.sql` (que acaba en `rollback`). Ale lo pega en el SQL Editor → «RLS OK» y nada queda creado (comprobar en *Table Editor*).
- [ ] **Paso 4: aplicar:** `npx --prefix app supabase db push --remote` desde la raíz → aplica `20261205100000_esquema_inicial.sql`.
- [ ] **Paso 5: prueba contra el proyecto:** Ale pega `supabase/tests/rls.sql` en el SQL Editor → «RLS OK».
- [ ] **Paso 6: navegador** (`encore-web`, puerto 8085): sin sesión solo sale Acceso (probar a abrir `/perfil` a mano); un email que no es el suyo da el mismo mensaje y no llega correo; con su email llega el código, entra a Inicio; recargar mantiene la sesión; «Cerrar sesión» vuelve a Acceso. Captura de Acceso a 375 px.
- [ ] **Paso 7:** `PLAN.md`: fase 2 con ✅ y una línea de lo hecho (migración aplicada, `rls.sql` en verde, fecha). Commit `docs: fase 2 hecha`. Hook en verde.

---

## Decisiones que tomo en el plan (revísalas)

- **País** y **estado de emparejamiento** (`si`/`no`/`revisar`) en `conciertos`, y **valoración y nota** en `festivales`: están en el modelo de la sección 5 del spec.
- **`festival_acompanantes`**: el spec da acompañantes al festival (y la fila de festival los muestra). Si prefieres derivarlos de sus conciertos, la quito.
- **Topes:** 3000 conciertos, 500 festivales, 500 acompañantes por cuenta; 150 canciones y 30 acompañantes por concierto. Hoy tienes unos 128 conciertos.
- **Sin `unique (artista, fecha)`** todavía: la regla de duplicados (artista normalizado + fecha) es de la importación, fase 4.
- **La media estrella se guarda ya**, pero se dibuja en la fase 5; hasta entonces `estrellas(4.5)` pinta 4.
