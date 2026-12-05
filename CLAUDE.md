# Encore — contexto para Claude Code

App personal para guardar **mi historia de conciertos y festivales**: valoración, nota, setlist y con quién fui, más los próximos y estadísticas. Parte de la nota de Google donde los apunto hoy (nombre del concierto, fecha y con quién).

Proyecto **personal**, sin relación con Stratio. Uso propio, sin comercializar por ahora. Idioma de la app y de la conversación: **español**.

Sigue la misma lógica que Butaca (`../Butaca/CLAUDE.md`): mismo stack, mismas reglas de seguridad y misma forma de trabajar.

## Cómo trabajamos

- **Iterativo e incremental.** Una fase de `PLAN.md` por sesión. Al acabar: lo pruebo en el navegador, commit y siguiente.
- Antes de programar una fase, propón el enfoque en pocas líneas y espera mi OK si hay decisiones abiertas.
- Cambios pequeños y revisables. No adelantes trabajo de fases posteriores.
- **No asumas infraestructura**: repositorio, alojamiento o servicios nuevos los decido yo. Pregunta antes de añadir una dependencia o un servicio.

## Reglas de seguridad (no negociables)

- **Ninguna clave secreta en el cliente** (web ni móvil). Todo lo que se empaqueta en la app es público.
  - La API key de setlist.fm vive **solo** como secreto en el servidor (Edge Function `setlistfm-proxy`).
  - La API key de Anthropic vive **solo** como secreto en el servidor (Edge Function `ai`). La crea la usuaria, con límite de gasto; Claude no la ve ni la manipula.
  - En la app solo van `EXPO_PUBLIC_SUPABASE_URL` y la clave **publicable** de Supabase. Nunca `service_role` / `sb_secret_…`.
- **IA:** salida con esquema fijo y validado; límite diario y de gasto; si falla, vuelta a las reglas. El texto de la nota es entrada no confiable.
- `.env*` en `.gitignore` (salvo `.env.example`). gitleaks antes de cada commit.
- **RLS activado en todas las tablas**; cada fila pertenece a `auth.uid()`. Registro cerrado.
- El proxy de setlist.fm solo permite operaciones en lista blanca, valida parámetros (zod), limita peticiones y restringe CORS.
- Entrada no confiable (texto de la nota, búsquedas): límites de tamaño, líneas y longitud, sin ejecutar nada de su contenido.
- Web: CSP estricta, HSTS, `frame-ancestors 'none'`, sin `dangerouslySetInnerHTML`. Móvil: sesión en SecureStore.
- Dependencias con versión fijada; `npm audit` sin vulnerabilidades moderadas o superiores.
- Referencias: OWASP ASVS nivel 1 (web y API) y OWASP MASVS (móvil).

## Decisiones tomadas

- **Stack:** Expo (React Native) con salida web, como Butaca. Primero itero en web y luego paso al Android con el mismo código.
- **Backend:** Supabase (acceso por código de 6 dígitos al email, Postgres con RLS, Edge Functions).
- **Plataforma:** Android. Sin iOS por ahora.
- **Datos de conciertos:** API de setlist.fm (uso no comercial, atribución «Setlists de setlist.fm»). Fotos de artistas desde Wikidata y Wikimedia Commons a partir del mbid (fase 3.5, 05-12-2026; Deezer se descartó por sus condiciones), pedidas por la Edge Function `fotos-artistas` y guardadas en caché en `fotos_artistas`. Solo licencias libres (CC0, dominio público, CC BY, CC BY-SA), con autor y licencia a la vista y pantalla de créditos. La entrada de papel sigue siendo la firma de cada concierto.
- **Importación:** pegar el texto de la nota de Google. La IA (Claude Haiku 5.5) lo convierte en conciertos, festivales y próximos; si falla, un analizador por reglas.
- **Festivales:** entidad propia que contiene los conciertos vistos en ellos.
- **Diseño:** estética «Cartel de gira»: negro, blanco roto y naranja `#FF5A3C`, con Big Shoulders Display (títulos en mayúsculas) y Archivo. Icono «apilado» (EN/CO/RE). Ver `DISENO.md`.

## Estructura de esta carpeta

- `PLAN.md` — fases y criterios de «hecho».
- `DISENO.md` — decisiones de diseño y enlace al lienzo.
- `docs/superpowers/specs/2026-11-28-encore-design.md` — documento de diseño completo.
- `Encore_mockups_originales.zip` — bocetos originales (referencia, ya unificados en el lienzo).
