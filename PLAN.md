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
| 3 · Proxy de setlist.fm | Edge Function con la clave de setlist.fm que solo permite buscar setlists por artista y fecha, y por festival y año. Valida parámetros y limita peticiones. Foto del artista desde la API de Deezer (Edge Function con caché; revisar condiciones y atribución). Añadir un concierto con el botón +. | Añades un concierto buscándolo, sale con sala, ciudad y setlist, y la clave no aparece en el código del navegador. |
| 4 · Importar tu nota | Pegar el texto, la IA lo convierte por tandas (con analizador por reglas de respaldo), emparejar con setlist.fm, pantalla de revisión, guardar sin duplicar y aviso de «sin emparejar» en Inicio. | Tu nota real queda importada, te dice cuántas líneas no ha entendido, y si la importas otra vez no se duplica nada. |

## Fases 5–9 · Producto y salida al móvil

| Fase | Qué se construye | Hecho cuando |
| --- | --- | --- |
| 5 · Ficha y festivales | Ficha de concierto completa: valoración, favorito, nota, con quién fui y setlist con canciones favoritas. Festival con días y «¿A quién más viste?» para marcar conciertos. | Abres un festival importado, marcas los grupos que viste y cada uno aparece con su setlist. |
| 6 · Estadísticas | Totales, conciertos por año, racha, con quién más, artistas más vistos y canciones que más has oído en directo. | Los números cuadran con tus datos reales (una prueba los recalcula). |
| 7 · Próximos y copia | Pestaña Próximos, paso automático a la historia cuando llega la fecha, aviso local el día antes y exportar una copia (JSON y CSV). | Recibes el aviso de un concierto de prueba y el archivo exportado contiene todo. |
| 7.5 · Tu año en directo | Pantalla «Por año» de Estadísticas y el resumen anual como historias (6 pantallas y cartel final que se guarda como imagen), con su aviso local el 15 de diciembre y el bloque en Inicio. | Con tus datos reales, el resumen de 2026 cuadra con Estadísticas y el cartel se guarda en la galería. |
| 8 · Seguridad del proyecto | Cabeceras de seguridad en la web, revisión automática en cada commit (tipos, vulnerabilidades y gitleaks) y repaso con OWASP. Pruebas de inyección en el texto de la nota. | La revisión automática pasa en verde y una nota con instrucciones maliciosas no cambia el formato ni saca datos. |
| 9 · Al móvil | Expo Go para probar y APK con EAS para el día a día. La usas de verdad 2 o 3 semanas y apuntas qué falla. | Tienes una lista de fallos y mejoras sacada del uso real. |

## Después · Backlog

- Foto propia del concierto (necesita Supabase Storage: decidirlo antes).
- Modo claro.
- Géneros musicales (necesitaría otra fuente de datos).
- Estadísticas por año tipo «tu año en conciertos».
