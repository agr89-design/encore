# Fase 1 · Esqueleto visual — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** una app Expo con versión web que enseña las pantallas del lienzo («Pantallas · estética A») con datos inventados, recorribles con `npm run web`, sin backend.

**Architecture:** misma forma que Butaca: `app/` con expo-router (`src/app`), componentes en `src/components`, lógica pura y probada en `src/lib`, tokens en `src/theme/tokens.ts`. Los datos de ejemplo viven en `src/datos/ejemplo.ts` con los tipos del modelo del spec (`src/datos/tipos.ts`); las pantallas **calculan** sus cifras con las funciones de `src/lib`, así en la fase 2 solo cambia de dónde salen los datos.

**Tech Stack:** Expo 58.0.24, expo-router 58.0.31, React 19.3.0, react-native 0.88.1, react-native-web 0.21.4, react-native-svg 15.16.0, TypeScript 6.0.3, `@expo-google-fonts/big-shoulders-display` y `@expo-google-fonts/archivo`, tests con `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-28-encore-design.md` (secciones 5, 8 y 9), con `DISENO.md` y el lienzo https://claude.ai/artifact/FkkZYED8NZdLrPGZFEg8P4 como referencia visual.

## Antes de empezar (necesita a Ale)

1. **Repositorio (Fase 0):** hecho, `https://github.com/agr89-design/encore` (rama `main`). Push solo cuando Ale lo pida.
2. **Dependencias nuevas** respecto a Butaca: `@expo-google-fonts/big-shoulders-display` y `@expo-google-fonts/archivo` (versión fijada a la última publicada al instalar). El resto son las mismas de Butaca, con las mismas versiones.
3. **Icono:** en esta fase el icono «Apilado» se hace como componente (`IconoApilado`, SVG con la fuente) y se usa en Perfil › Sobre Encore. Los PNG del icono adaptativo de Android se generan en la **fase 9**, que es cuando hacen falta para el APK (generarlos ahora exigiría otra dependencia, p. ej. resvg o Pillow, que no hay).

## Global Constraints

- Versiones fijadas exactas (sin `^` ni `~`), `overrides` de minimatch `11.0.8` como en Butaca; `npm audit` sin avisos moderados o superiores.
- Sin backend, sin Supabase, sin claves, sin `.env` en esta fase. Nada de fases posteriores (ni importación real, ni setlist.fm, ni «Tu 2026 en directo»).
- Colores (DISENO.md): fondo `#0D0D0D`, superficie `#161514`, líneas `#2B2927` / `#3A3734`, texto `#F5F1E8`, secundario `#A39E95`, naranja `#FF5A3C` **siempre con texto `#0D0D0D` encima**, papel `#F5F1E8`, rojo sobre papel `#C2381F`.
- Tipos: Big Shoulders Display 800–900 en mayúsculas para títulos, artistas y números; Archivo 400–700 para texto. Etiquetas en mayúsculas con espaciado ancho.
- Botones: esquinas de 2 px, 48–54 px de alto, en mayúsculas. Principal naranja; secundario con borde de 2 px blanco roto. Chips rectangulares (seleccionado: fondo blanco roto, texto negro). FAB cuadrado naranja de 60 px.
- Márgenes laterales de 24 px en todas las pantallas; zonas táctiles ≥ 44 px; iconos con `accessibilityLabel`; estrellas anunciadas como texto («4 de 5»).
- Barra inferior: Inicio · Estadísticas · Perfil; la activa con raya naranja de 3 px arriba. Cambiar de sección sustituye la pantalla (`animation: 'none'`).
- Sin `dangerouslySetInnerHTML`. Identificadores y textos en español. Sin la palabra «Wrapped».
- Atribución «Setlists de setlist.fm» bajo cada setlist (aunque los datos sean inventados).

## Review Focus

1. **Nombres largos de artista** (p. ej. «King Gizzard & The Lizard Wizard») en la entrada de papel y las filas: deben partirse o reducirse, nunca salirse de la pantalla. → test de `tamanoTitulo` en la tarea 2.
2. **Años sin conciertos** (2020 en el ejemplo): aparecen a 0 en la gráfica y cortan la racha. → tests de `conciertosPorAnio` y `racha` en la tarea 2.
3. **Concierto o festival con id que no existe** (`/concierto/999` escrito a mano en la URL web): pantalla «No encontrado» con volver, no un error. → paso de verificación en las tareas 4 y 5.
4. **Concierto sin valoración, sin nota, sin acompañantes o sin setlist:** la ficha oculta esa sección o pone «Sin valorar», sin huecos raros. → test de `textoValoracion(undefined)` en la tarea 2 y un concierto de ejemplo así en la tarea 3.
5. **Fechas en el límite** (1 de enero, 31 de diciembre, zona horaria): el «12 SEP» y el año no se desplazan un día. → tests de `fechaCorta` en la tarea 2 (las fechas son `YYYY-MM-DD` y se parten como texto, sin `new Date`).

---

### Task 1 (Tarea 1): Proyecto Expo con tema, fuentes y barra inferior

**Files:**
- Create: `app/package.json`, `app/app.json`, `app/tsconfig.json`, `app/.gitignore` (copia del de Butaca), `app/scripts/audit.mjs` y `app/audit-excepciones.json` (copia de Butaca, con `[]`)
- Create: `app/src/theme/tokens.ts`, `app/src/components/ui.tsx`, `app/src/components/Iconos.tsx`, `app/src/components/BarraInferior.tsx`
- Create: `app/src/app/_layout.tsx`, `app/src/app/index.tsx`, `app/src/app/estadisticas/index.tsx`, `app/src/app/perfil.tsx` (las tres con un título provisional)
- Create: `.claude/launch.json`, `.githooks/pre-commit` (copia del de Butaca, mismo contenido), `.gitignore` en la raíz con `.env*` y `!.env.example`

**Interfaces:**
- Produces:
  - `COLORES` con `bg, surface, line, line2, text, muted, accent, onAccent, paper, onPaper, paperRed` (valores de Global Constraints).
  - `FUENTES = { titulo: 'BigShouldersDisplay_900Black', tituloMedio: 'BigShouldersDisplay_800ExtraBold', texto: 'Archivo_400Regular', textoMedio: 'Archivo_500Medium', textoFuerte: 'Archivo_700Bold' }`.
  - `MEDIDAS = { margen: 24, tactil: 44, radio: 2, botonAlto: 52, fab: 60 }`.
  - `ui.tsx`: `Texto({ variante: 'titulo' | 'cuerpo' | 'etiqueta' | 'secundario', tamano?, color?, children })`, `Titular({ children })` (raya de 2 px blanco roto encima + título), `Boton({ texto, tipo: 'principal' | 'secundario', onPress })`, `Chip({ texto, activo, onPress })`, `Pantalla({ children, barra?: Seccion })` (fondo, márgenes de 24, scroll y barra inferior opcional).
  - `Iconos.tsx`: `Icono({ nombre: NombreIcono, tamano?, color? })` con `NombreIcono = 'inicio' | 'estadisticas' | 'perfil' | 'buscar' | 'mas' | 'atras' | 'cerrar' | 'corazon' | 'aviso'`.
  - `BarraInferior({ activa: Seccion })`, `Seccion = 'inicio' | 'estadisticas' | 'perfil'`.

- [ ] **Step 1: Crear `app/` copiando la estructura de Butaca**

`package.json` con `"name": "encore"`, `"main": "expo-router/entry"`, los scripts `web`, `start`, `typecheck`, `test` y `audit` idénticos a Butaca, y solo las dependencias que usa esta fase: expo, expo-router, expo-font, expo-status-bar, expo-constants, expo-linking, @expo/metro-runtime, react, react-dom, react-native, react-native-web, react-native-svg, react-native-safe-area-context, react-native-screens, las dos de fuentes; devDependencies typescript y @types/react. Mismas versiones exactas que en `Butaca/app/package.json`. Sin expo-secure-store (llega en la fase 2).
`app.json`: name `Encore`, slug `encore`, scheme `encore`, `orientation: portrait`, `userInterfaceStyle: dark`, `backgroundColor: #0D0D0D`, `android.package: app.encore`, `allowBackup: false`, `web.output: single`, plugins `expo-router` y `expo-font`. Sin `icon` ni `adaptiveIcon` todavía (ver «Antes de empezar», punto 3).
`launch.json`: configuración `encore-web` con `npm --prefix app run web -- --port 8085` (8081 es de Butaca).

- [ ] **Step 2: Instalar y comprobar**

Run: `npm --prefix app install` y luego `npm --prefix app run typecheck` y `npm --prefix app run audit`
Expected: instalación sin errores, typecheck sin errores, audit «sin avisos».

- [ ] **Step 3: Tema, componentes base, iconos y barra inferior**

`_layout.tsx` carga las fuentes con `useFonts` (pantalla en `#0D0D0D` mientras cargan), `SafeAreaProvider`, `StatusBar style="light"` y `Stack` con `headerShown: false`, `contentStyle` en `bg`, y `animation: 'none'` en `index`, `estadisticas/index` y `perfil`. La barra sigue el patrón de `Butaca/app/src/components/BarraInferior.tsx` (tablist, `useSafeAreaInsets`, `router.replace`), pero la sección activa lleva una raya naranja de 3 px arriba y el texto en blanco roto; las demás en `muted`. Iconos de trazo recto (`strokeLinecap="square"`), 24 px.

- [ ] **Step 4: Verificar en el navegador**

Run: `preview_start` con `encore-web`; abre `/`, pulsa Estadísticas y Perfil.
Expected: fondo negro, títulos en Big Shoulders en mayúsculas, la barra cambia de sección y la raya naranja se mueve. Sin errores en la consola.

- [ ] **Step 5: Commit** — `feat: proyecto Expo de Encore con tema Cartel de gira y barra inferior`

---

### Task 2 (Tarea 2): Lógica pura (fechas, historia, estadísticas) con TDD

**Files:**
- Create: `app/src/lib/fechas.ts`, `app/src/lib/fechas.test.ts`
- Create: `app/src/lib/historia.ts`, `app/src/lib/historia.test.ts`
- Create: `app/src/lib/estadisticas.ts`, `app/src/lib/estadisticas.test.ts`
- Create: `app/src/datos/tipos.ts`

**Interfaces:**
- Produces (`tipos.ts`, del modelo del spec, sección 5):
  ```ts
  type Fecha = string; // 'YYYY-MM-DD'
  type Cancion = { titulo: string; enEncore?: boolean; favorita?: boolean };
  type Concierto = { id: string; artista: string; fecha: Fecha; sala: string; ciudad: string; pais: string;
    setlist: Cancion[]; acompanantes: string[]; valoracion?: 1|2|3|4|5; nota?: string; favorito: boolean;
    festivalId?: string; emparejado: 'si' | 'no' | 'revisar' };
  type Festival = { id: string; nombre: string; edicion: number; inicio: Fecha; fin: Fecha; ciudad: string;
    acompanantes: string[]; valoracion?: 1|2|3|4|5; nota?: string };
  type Proximo = { id: string; titulo: string; fecha: Fecha; ciudad: string; sala?: string; festivalId?: string; acompanantes: string[] };
  type FilaHistoria = { tipo: 'concierto'; concierto: Concierto } | { tipo: 'festival'; festival: Festival; conciertos: Concierto[] };
  ```
- Produces (`lib`):
  - `fechaCorta(f: Fecha): string` → `'12 SEP'`; `anioDe(f: Fecha): number`; `mesDe(f: Fecha): number` (1–12); `diasEntre(inicio: Fecha, fin: Fecha): Fecha[]`; `fechaLarga(f: Fecha): string` → `'12 de septiembre de 2025'`.
  - `textoValoracion(v?: number): string` → `'4 de 5'` o `'Sin valorar'`; `estrellas(v?: number): string` → `'★★★★☆'` o `''`.
  - `historiaPorAnio(conciertos: Concierto[], festivales: Festival[]): { anio: number; filas: FilaHistoria[] }[]` — años de más reciente a más antiguo; dentro, filas por fecha descendente; los conciertos con `festivalId` no salen sueltos, van dentro de la fila de su festival.
  - `numeroEnHistoria(conciertos: Concierto[], id: string): number` — posición 1-based por fecha ascendente (empate: por `id`).
  - `tamanoTitulo(texto: string, base: number): number` — `base` hasta 12 caracteres; por encima reduce proporcionalmente con mínimo `base * 0.55`.
  - `conciertosPorAnio(conciertos: Concierto[], desde: number, hasta: number): { anio: number; total: number }[]` — incluye años a 0.
  - `racha(conciertos: Concierto[]): { desde: number; hasta: number; anios: number } | null` — la secuencia más larga de años consecutivos con ≥ 1 concierto (empate: la más reciente).
  - `ranking<T>(items: T[], clave: (x: T) => string | string[], limite: number): { nombre: string; total: number }[]` — para artistas, acompañantes, ciudades y canciones; orden por total desc y luego nombre asc.
  - `resumenAnio(conciertos: Concierto[], festivales: Festival[], anio: number)` → `{ total, festivales, ciudades, porMes: number[12], primero?: Concierto, ultimo?: Concierto, mejor?: Concierto, conQuien: {nombre,total}[], primerasVeces: string[] }` (primeras veces = artistas cuyo primer concierto de toda la historia cae en ese año).

- [ ] **Step 1: Escribir los tests que fallan**

Casos mínimos (con `node:assert/strict` y `node:test`, como Butaca):
```ts
assert.equal(fechaCorta('2025-09-12'), '12 SEP');
assert.equal(fechaCorta('2025-01-01'), '1 ENE');
assert.equal(anioDe('2025-12-31'), 2025);
assert.deepEqual(diasEntre('2026-07-09', '2026-07-11'), ['2026-07-09', '2026-07-10', '2026-07-11']);
assert.equal(fechaLarga('2025-09-12'), '12 de septiembre de 2025');
assert.equal(textoValoracion(4), '4 de 5');
assert.equal(textoValoracion(undefined), 'Sin valorar');
assert.equal(estrellas(3), '★★★☆☆');
assert.equal(tamanoTitulo('Jungle', 56), 56);
assert.ok(tamanoTitulo('King Gizzard & The Lizard Wizard', 56) >= 56 * 0.55);
assert.ok(tamanoTitulo('King Gizzard & The Lizard Wizard', 56) < 56);
// conciertos en 2019, 2021, 2022, 2023 → 2020 sale a 0 y la racha es 2021–2023
assert.deepEqual(conciertosPorAnio(c, 2019, 2023).map((a) => a.total), [1, 0, 1, 1, 1]);
assert.deepEqual(racha(c), { desde: 2021, hasta: 2023, anios: 3 });
assert.equal(racha([]), null);
// historiaPorAnio: un festival con 2 conciertos → 1 fila 'festival' con 2 conciertos y ninguno suelto
// numeroEnHistoria: el más antiguo es 1; dos el mismo día se ordenan por id
// ranking: acompañantes ['Laura','Dani'] cuentan una vez cada uno; empate → orden alfabético
// resumenAnio: porMes tiene 12 posiciones; primerasVeces excluye a un artista ya visto en un año anterior
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npm --prefix app test`
Expected: FAIL (módulos sin exportar).

- [ ] **Step 3: Implementar `fechas.ts`, `historia.ts` y `estadisticas.ts`**

Las fechas se parten como texto (`f.split('-')`), nunca con `new Date(f)`, para no desplazarse por la zona horaria; `diasEntre` puede usar `Date.UTC`. Meses cortos: `ENE FEB MAR ABR MAY JUN JUL AGO SEP OCT NOV DIC`.

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npm --prefix app test` y `npm --prefix app run typecheck`
Expected: todo en verde.

- [ ] **Step 5: Commit** — `feat: lógica de fechas, historia y estadísticas con tests`

---

### Task 3 (Tarea 3): Datos de ejemplo e Inicio

**Files:**
- Create: `app/src/datos/ejemplo.ts`, `app/src/datos/ejemplo.test.ts`
- Create: `app/src/components/FilaConcierto.tsx`, `app/src/components/FilaFestival.tsx`, `app/src/components/BotonFlotante.tsx`
- Modify: `app/src/app/index.tsx`

**Interfaces:**
- Consumes: tipos y funciones de la tarea 2; `ui.tsx`, `Iconos`, `BarraInferior` de la tarea 1.
- Produces: `CONCIERTOS: Concierto[]`, `FESTIVALES: Festival[]`, `PROXIMOS: Proximo[]`, `LINEAS_SIN_EMPAREJAR = 2`, `HOY: Fecha = '2026-12-05'`; `buscarConcierto(id)`, `buscarFestival(id)`; `FilaConcierto({ concierto, onPress })`, `FilaFestival({ festival, vistos, onPress })`, `BotonFlotante({ onPress, accessibilityLabel })`.

- [ ] **Step 1: Test de coherencia de los datos**

`ejemplo.test.ts`: ids únicos; todo `festivalId` existe en `FESTIVALES`; la fecha de cada concierto de festival cae entre `inicio` y `fin`; todos los `PROXIMOS` tienen fecha posterior a `HOY`; ningún concierto pasado tiene fecha posterior a `HOY`; hay al menos un concierto sin valoración, sin nota y sin setlist (Review Focus 4) y uno con nombre largo (Review Focus 1).

- [ ] **Step 2: Escribir `ejemplo.ts`**

Unos 25 conciertos de 2018 a 2026 sin ninguno en 2020, con artistas del lienzo (Fontaines D.C., Jungle, The 1975, Limp Bizkit, Arctic Monkeys…), 3 festivales (Mad Cool 2025 y 2026, uno más) con 2–4 conciertos cada uno, acompañantes Laura, Dani y Marta, y 2 próximos. El setlist de Limp Bizkit sin «Yellow» y con la sección Encore marcada. Run: `npm --prefix app test` → PASS.

- [ ] **Step 3: Inicio**

Como `Main.dc.html`: «ENCORE» grande con el total, raya naranja, buscar arriba a la derecha (icono, sin acción en esta fase), chips «Mi historia» · «Próximos» (cambian la lista en la misma pantalla), aviso «2 líneas sin emparejar» (lleva a `/importar`), el próximo concierto en bloque naranja con texto negro, y la historia de `historiaPorAnio` con el año como separador. Cada fila de concierto lleva la fecha corta en naranja a la izquierda; los festivales, la etiqueta FESTIVAL y cuántos viste. FAB «+» (`accessibilityLabel="Añadir concierto o festival"`) sin acción todavía.

- [ ] **Step 4: Verificar en el navegador**

Expected: se parece a «Inicio» del lienzo; 2020 no aparece en la lista; los chips cambian entre historia y próximos; el nombre largo no se sale.

- [ ] **Step 5: Commit** — `feat: datos de ejemplo e Inicio`

---

### Task 4 (Tarea 4): Ficha de concierto con la entrada de papel

**Files:**
- Create: `app/src/components/Entrada.tsx`, `app/src/components/Estrellas.tsx`, `app/src/components/Cabecera.tsx`, `app/src/components/NoEncontrado.tsx`
- Create: `app/src/app/concierto/[id].tsx`
- Create: `app/src/components/FotoArtista.tsx`
- Modify: `app/src/components/FilaConcierto.tsx` (miniatura)

**Interfaces:**
- Consumes: `buscarConcierto`, `numeroEnHistoria`, `fechaCorta`, `fechaLarga`, `tamanoTitulo`, `textoValoracion`, `estrellas`.
- Produces: `Entrada({ artista, fecha, sala, ciudad, numero })` (papel `#F5F1E8`, muescas a los lados, línea discontinua, artista con `tamanoTitulo(artista, 56)`, «Nº 87 en tu historia» en `#C2381F`); `Estrellas({ valor, tamano? })` con `accessibilityLabel={textoValoracion(valor)}`; `Cabecera({ titulo?, accion? })` (flecha volver de 44 px, `router.back()` o `/` si no hay historia); `NoEncontrado({ que: 'concierto' | 'festival' })`.

- [ ] **Step 0: Hueco de la foto del artista (decisión del 05-12-2026)**

`FotoArtista({ artista: string, tamano: number | 'ancho', uri?: string })`: si hay `uri`, la imagen (esquinas de 2 px, `accessibilityLabel={`Foto de ${artista}`}`); si no, un cuadrado `surface` con borde `line2` y las iniciales del artista (máximo 2 letras, de las dos primeras palabras) en Big Shoulders 900, color `muted`, decorativo (`aria-hidden`). En esta fase nunca hay `uri` (la foto real llega de Deezer en la fase 3). `iniciales(artista: string): string` va en `src/lib/texto.ts` con su test (`'Fontaines D.C.'` → `'FD'`, `'Jungle'` → `'J'`, `'  '` → `''`). En la ficha: `FotoArtista tamano="ancho"` (alto 200) encima de la entrada. En `FilaConcierto`: miniatura de 48 px entre la fecha y el texto.

- [ ] **Step 1: Ficha**

Como `Concierto.dc.html`: entrada, valoración, favorito (corazón naranja), nota, «Con quién fui» como chips y setlist numerado con la sección ENCORE separada y la atribución «Setlists de setlist.fm» debajo. Si es de un festival, enlace «Parte de MAD COOL 2025». Las secciones vacías no se pintan (valoración vacía → «Sin valorar»). Favorito y estrellas son visuales: no guardan nada en esta fase.

- [ ] **Step 2: Verificar en el navegador**

Abre varios conciertos desde Inicio, el de nombre largo y el que no tiene setlist; y `/concierto/999`.
Expected: se parece a «Ficha de concierto»; `/concierto/999` enseña «No encontrado» con volver; numeración del setlist sin saltos.

- [ ] **Step 3: Commit** — `feat: ficha de concierto con la entrada de papel`

---

### Task 5 (Tarea 5): Festival

**Files:**
- Create: `app/src/app/festival/[id].tsx`

**Interfaces:**
- Consumes: `buscarFestival`, `diasEntre`, `fechaCorta`, `FilaConcierto`, `Chip`, `Cabecera`, `NoEncontrado`.

- [ ] **Step 1: Pantalla de festival**

Como `Festival.dc.html`: etiqueta FESTIVAL, nombre y edición en grande, días y acompañantes, tres cifras (días, conciertos vistos, valoración), «Los que viste» (filas que abren la ficha) y «¿A quién más viste?» con una pestaña por día de `diasEntre` y casillas naranjas con un cartel inventado por día (constante en la propia pantalla, marcada como ejemplo; las casillas cambian solo en memoria).

- [ ] **Step 2: Verificar en el navegador**

Expected: se parece a «Festival»; las pestañas cambian de día; `/festival/999` enseña «No encontrado».

- [ ] **Step 3: Commit** — `feat: pantalla de festival`

---

### Task 6 (Tarea 6): Estadísticas («Todo» y «Por año»)

**Files:**
- Create: `app/src/components/Barras.tsx` (gráfica de barras con `react-native-svg` o `View`s)
- Modify: `app/src/app/estadisticas/index.tsx`
- Create: `app/src/app/estadisticas/anio.tsx`

**Interfaces:**
- Consumes: `conciertosPorAnio`, `racha`, `ranking`, `resumenAnio`, datos de ejemplo.
- Produces: `Barras({ datos: { etiqueta: string; total: number; destacado?: boolean }[], alto?: number })` con `accessibilityLabel` que lee los valores («2025: 4 conciertos…»).

- [ ] **Step 1: «Todo»**

Como `Estadisticas.dc.html`: chips «Todo» · «Por año» arriba (Por año hace `router.replace('/estadisticas/anio')`), cifras (conciertos, festivales, artistas, ciudades), gráfica por año con 2020 a 0, racha en bloque naranja, con quién más, artistas más vistos, ciudades que más pisas (barras), festival favorito en bloque de papel (el de más ediciones) y canciones más oídas en directo.

- [ ] **Step 2: «Por año»**

Como `EstadisticasAnio.dc.html`: selector de año (chips con los años que tienen conciertos, por defecto el más reciente con datos), «TU 2025» en grande, cifras del año, tu mes (`Barras` con 12 meses, el máximo destacado en naranja), el primero y el último, el mejor con tu nota, con quién y primeras veces. Un año elegido sin datos no existe en el selector.

- [ ] **Step 3: Verificar en el navegador**

Expected: se parecen a «Estadísticas» y «Tu año en directo»; cambiar de año cambia todas las cifras; la barra inferior marca Estadísticas en las dos.

- [ ] **Step 4: Commit** — `feat: estadísticas Todo y Por año`

---

### Task 7 (Tarea 7): Importar, Perfil e icono apilado

**Files:**
- Create: `app/src/app/importar.tsx`, `app/src/components/IconoApilado.tsx`
- Modify: `app/src/app/perfil.tsx`

**Interfaces:**
- Consumes: `ui.tsx`, `Cabecera`, `Icono`.
- Produces: `IconoApilado({ tamano: number })` — cuadrado negro con EN / CO / RE en tres líneas de Big Shoulders 900, RE en naranja; con `tamano` en px y la máscara circular opcional (`redondo?: boolean`).

- [ ] **Step 1: Importar (solo visual)**

Como `Importar.dc.html`: caja con un texto de nota de ejemplo (no editable en esta fase), «N de N+2 entendidas» (N = `CONCIERTOS.length`, 2 = `LINEAS_SIN_EMPAREJAR`, para que cuadre con Inicio), cuatro cajas de resumen, detalle por línea con su estado y botón «Guardar» que vuelve a Inicio sin guardar nada. Un aviso pequeño «Vista de ejemplo» para que no se confunda con la importación real (fase 4).

- [ ] **Step 2: Perfil**

Como `Perfil.dc.html`: importar (lleva a `/importar`), exportar copia, aviso de próximos (interruptor naranja, solo en memoria), email de ejemplo `tu@correo` y «Sobre Encore» con `IconoApilado` y la versión de `app.json`. Las filas sin destino aún no hacen nada y no lo esconden: subtítulo «Próximamente».

- [ ] **Step 3: Verificar en el navegador**

Expected: se parecen a «Importar tu nota» y «Perfil y ajustes»; el icono se ve como el 6 de «Estéticas e icono».

- [ ] **Step 4: Commit** — `feat: importar (vista), perfil e icono apilado`

---

### Task 8 (Tarea 8): Repaso final contra el lienzo

**Files:**
- Modify: lo que salga del repaso.
- Modify: `PLAN.md` (marcar la fase 1 como hecha solo cuando Ale la haya probado).

- [ ] **Step 1: Revisión automática completa**

Run: `npm --prefix app run typecheck`, `npm --prefix app test`, `npm --prefix app run audit`
Expected: todo en verde.

- [ ] **Step 2: Recorrido en el navegador a 390 px de ancho**

Recorre Inicio → concierto → festival → importar → estadísticas (Todo y Por año) → perfil, comparando cada una con su tablero del lienzo. Comprueba: márgenes de 24 px, nada pegado al borde, texto negro sobre el naranja, sin errores en la consola, tabulador y lector (`read_page`) con etiquetas en iconos y estrellas.

- [ ] **Step 3: Entregar a Ale para que lo pruebe** con `preview_start encore-web`, y commit cuando dé el OK.
