# Encore — Plan de trabajo

Encore es un proyecto personal que se construye por fases cortas en Claude Code, igual que Butaca. Cada fase se prueba en el navegador y se cierra con un commit antes de pasar a la siguiente.

Diseño: `docs/superpowers/specs/2026-11-28-encore-design.md` · Pantallas: `DISENO.md`

## Condiciones del proyecto

- **Personal:** sin relación con Stratio. Uso propio, sin comercializar.
- **Seguridad desde el principio:** ninguna API key en el cliente; las de setlist.fm y Anthropic, solo como secretos en el servidor.
- **Datos en Supabase con RLS:** cada fila solo es accesible con tu sesión.
- **Primero web, luego Android:** el mismo código (Expo).
- **Iterativo e incremental:** una fase por sesión; probar, hacer commit y seguir.
- **Nada de infraestructura asumida:** el repositorio y el alojamiento los eliges tú.

## Fase 0 · Preparación (una vez)

- [x] Decidir dónde vive el código (repositorio) y hacer `git init` → https://github.com/agr89-design/encore
- [x] Node instalado (v26, ya lo tenías por Butaca)
- [x] Crear un proyecto nuevo de Supabase para Encore (separado de Butaca) → `encore`, región eu-west-1 (Irlanda), plan Free; Data API activa, sin permisos automáticos en tablas nuevas, RLS automático
- [x] Pedir la API key de setlist.fm (https://api.setlist.fm, uso no comercial) → guardada por Ale
- [x] Clave de Anthropic propia para Encore (workspace `Encore`, límite de 5 €/mes) → guardada por Ale

**Hecho cuando:** la carpeta está lista y tienes las dos claves guardadas (sin pegarlas en el chat).

## Fases 1–4 · Base y datos

| Fase | Qué se construye | Hecho cuando |
| --- | --- | --- |
| 1 · Esqueleto visual | Proyecto Expo con versión web: estética «Cartel de gira» (Big Shoulders Display y Archivo), icono apilado, barra inferior y las 6 pantallas del lienzo con datos inventados. Sin backend. | Con `npm run web` recorres todas las pantallas en el navegador y se parecen al lienzo. |
| 2 · Acceso y base de datos ✅ | Acceso por código al email, registro cerrado y tablas con RLS: conciertos, festivales, acompañantes, setlists y canciones favoritas. Sesión del móvil en el almacén cifrado. Plan: `docs/superpowers/plans/2026-12-05-fase-2-acceso-y-base-de-datos.md`. Hecho el 05-12: migración `20261205100000_esquema_inicial.sql` (6 tablas con RLS, permisos explícitos, claves foráneas `(id, user_id)` para no enlazar filas ajenas, valoración de 0,5 a 5 y topes por cuenta), ensayada con `ROLLBACK` y aplicada con `db push --remote`; `supabase/tests/rls.sql` en verde contra el proyecto. Pantalla «Acceso» con código de 6 dígitos (10 min), rutas protegidas y «Cerrar sesión» en Perfil. Correos desde tu Gmail por SMTP propio, con la plantilla del código. Las pantallas siguen con los datos de ejemplo. | Solo tú puedes entrar, y una prueba confirma que otra sesión no ve tus datos. |
| 3 · Proxy de setlist.fm ✅ | Edge Function con la clave de setlist.fm que solo permite buscar setlists por artista y fecha, y por festival y año (`buscar_festival` busca por recinto y año y, si no encuentra nada, por nombre de gira). Valida parámetros y limita peticiones. Añadir un concierto con el botón +. Plan: `docs/superpowers/plans/2026-12-05-fase-3-proxy-setlistfm.md`. Hecho el 05-12: migración `20261205110000_fase_3_setlistfm.sql` (`limite_peticiones` y `consumir_limite()` con 30 peticiones por 60 s fijas en el servidor, `crear_concierto` todo o nada y con RLS, índice único por artista normalizado y fecha para «Ya tienes este concierto.», `setlistfm_url`, `estado` solo `asistido` o `no_asistido` —«próximo» se calcula por la fecha, en hora local— y `festivales.anio` obligatorio con días opcionales), ensayada con `ROLLBACK` y aplicada con `db push --remote`; `supabase/tests/rls.sql` ampliado a 76 pasos. Edge Function `setlistfm-proxy` desplegada: sesión con `auth.getUser`, lista blanca de dos operaciones con zod, límite por usuario, CORS solo para `ALLOWED_ORIGINS` y 8 s de espera (401 sin sesión, 403 otro origen, 405 con GET). Pantalla «Añadir concierto»: buscar en setlist.fm o a mano, con quién fuiste y guardar; Inicio y ficha leen los datos reales, con la atribución «Setlists de setlist.fm» enlazada a cada setlist. Comprobado: el bundle web no contiene `api.setlist.fm`, `x-api-key` ni `SETLISTFM`. Estadísticas, festival, importar y perfil siguen con datos de ejemplo. **Decisión (05-12):** se guarda el setlist entero aunque las condiciones de setlist.fm solo permitan una caché corta; es una decisión consciente. **Fotos fuera de esta fase:** Deezer se descarta (condiciones del 27-10-2026) y pasan a la 3.5. **Ampliación (05-12): fecha aproximada y búsqueda por ciudad.** Migración `20261205120000_fecha_aproximada.sql` (`fecha_precision` día, mes o año; la fecha guarda el día 1 del mes o el 1 de enero; el índice de duplicados solo vale para día exacto; `crear_concierto` rechaza una aproximada futura); `rls.sql` a 83 pasos. `buscar_concierto` admite artista más fecha, ciudad o año (fecha y año no juntos), con páginas hasta la 10 y «Ver más». A mano: `DD/MM/AAAA`, `MM/AAAA` o `AAAA`; una fecha aproximada nunca es próxima y se muestra sin día inventado. | Añades un concierto buscándolo, sale con sala, ciudad y setlist, y la clave no aparece en el código del navegador. |
| 3.5 · Fotos de artistas ✅ | Foto del artista desde Wikidata y Wikimedia Commons a partir del mbid de setlist.fm, pedida por una Edge Function y guardada en caché, con el autor y la licencia de cada foto a la vista. Sin foto, las iniciales. La CSP de la fase 8 tendrá que permitir `upload.wikimedia.org` y `thumb.wikimedia.org`. **Hecho el 05-12 (código):** migración `20261205130000_fotos_artistas.sql` (tabla `fotos_artistas`, una fila por usuario y mbid, con RLS solo de lo propio y permisos de select, insert y update; la URL solo puede ser `https://thumb.wikimedia.org` o `https://upload.wikimedia.org` y sin query; con límites de longitud; «sin foto» es todo nulo; tope de 3000 por cuenta); `supabase/tests/rls.sql` pasa de 83 a 91 pasos. Edge Function `fotos-artistas`: sesión con `auth.getUser`, zod (de 1 a 10 mbids), `consumir_limite` y CORS por `ALLOWED_ORIGINS`; pide a Wikidata por SPARQL (P434 a P18) y luego a Commons (imageinfo, miniatura de 500 px), en serie, con User-Agent `Encore/0.35 (https://github.com/agr89-design/encore) supabase-edge-function` y 8 s de espera; solo licencias CC0, dominio público, CC BY y CC BY-SA (BY y BY-SA exigen autor); autor en texto plano de hasta 120 caracteres; caché de 90 días con foto y 30 sin foto; si Wikimedia falla o responde un error, no se guarda nada y se sirve la caché. App: la caché se lee junto con la historia y solo se piden los mbids que faltan o caducan, en lotes de 10 en serie; foto en las filas y en la ficha, con el crédito «Foto: autor · licencia · Wikimedia Commons» bajo la foto de la ficha; enlace «Fotos de Wikimedia Commons · Créditos» en Inicio y en la pantalla de festival; pantalla `/creditos`; sin mbid, o si la imagen no carga, las iniciales. **Desplegado el 05-12:** ensayo con `ROLLBACK` y `rls.sql` en «RLS OK» (91 pasos), `db push --remote`, `functions deploy fotos-artistas` (401 sin sesión, 405 con GET, 403 otro origen) y probado por Ale en el navegador. | La ficha y las filas muestran la foto de los artistas que la tienen en Commons, con su autor y licencia. |
| 4 · Importar tu nota | Pegar el texto, la IA lo convierte por tandas (con analizador por reglas de respaldo), emparejar con setlist.fm, pantalla de revisión, guardar sin duplicar y aviso de «sin emparejar» en Inicio. | Tu nota real queda importada, te dice cuántas líneas no ha entendido, y si la importas otra vez no se duplica nada. |

## Fases 5–9 · Producto y salida al móvil

| Fase | Qué se construye | Hecho cuando |
| --- | --- | --- |
| 5 · Ficha y festivales | Ficha de concierto completa: valoración, favorito, nota, con quién fui y setlist con canciones favoritas. Editar el concierto (artista, fecha y su precisión, sala, ciudad, país y con quién fui); borrar ya existe desde la fase 3. Festival con días y «¿A quién más viste?» para marcar conciertos. | Abres un festival importado, marcas los grupos que viste y cada uno aparece con su setlist. |
| 6 · Estadísticas | Totales, conciertos por año, racha, con quién más, artistas más vistos y canciones que más has oído en directo. | Los números cuadran con tus datos reales (una prueba los recalcula). |
| 7 · Próximos y copia | Pestaña Próximos, paso automático a la historia cuando llega la fecha, aviso local el día antes y exportar una copia (JSON y CSV). | Recibes el aviso de un concierto de prueba y el archivo exportado contiene todo. |
| 7.5 · Tu año en directo | Pantalla «Por año» de Estadísticas y el resumen anual como historias (6 pantallas y cartel final que se guarda como imagen), con su aviso local el 15 de diciembre y el bloque en Inicio. | Con tus datos reales, el resumen de 2026 cuadra con Estadísticas y el cartel se guarda en la galería. |
| 8 · Seguridad del proyecto | Cabeceras de seguridad en la web (la CSP con `connect-src` solo para Supabase, porque la app nunca llama a setlist.fm, y `img-src` con `https://upload.wikimedia.org` y `https://thumb.wikimedia.org` por las fotos de la 3.5: las miniaturas de Commons se sirven desde `thumb`), revisión automática en cada commit (tipos, vulnerabilidades y gitleaks) y repaso con OWASP. Pruebas de inyección en el texto de la nota. | La revisión automática pasa en verde y una nota con instrucciones maliciosas no cambia el formato ni saca datos. |
| 9 · Al móvil | Expo Go para probar y APK con EAS para el día a día. La usas de verdad 2 o 3 semanas y apuntas qué falla. | Tienes una lista de fallos y mejoras sacada del uso real. |

## Después · Backlog

- Foto propia del concierto (necesita Supabase Storage: decidirlo antes).
- Modo claro.
- Géneros musicales (necesitaría otra fuente de datos).
- Estadísticas por año tipo «tu año en conciertos».
