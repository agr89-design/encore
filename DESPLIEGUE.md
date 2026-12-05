# Encore — Despliegue

Ninguna clave secreta va en la app: solo `EXPO_PUBLIC_SUPABASE_URL` y la clave **publicable** de Supabase. Las claves de setlist.fm y de Anthropic viven en los secretos de Supabase y solo las leen las Edge Functions.

## Edge Functions

### `setlistfm-proxy` (fase 3)

Busca setlists en setlist.fm sin que la clave salga del servidor. Solo acepta dos operaciones (`buscar_concierto` y `buscar_festival`), exige sesión, limita las peticiones por usuario (`consumir_limite_de`: `busquedas` 30 por minuto o, con `para_importar: true`, `importar` 90 por minuto y 600 al día) y solo responde con CORS a los orígenes permitidos.

**Secretos (una vez, los pone Ale):** Supabase → *Edge Functions* → *Secrets*:

- `SETLISTFM_API_KEY` — la clave de la API de setlist.fm (se pega en el panel; no va al repositorio ni a ningún otro sitio).
- `ALLOWED_ORIGINS` — `http://localhost:8085` (la web en desarrollo). Cuando haya web publicada, se añade su URL separada por comas, sin quitar la de desarrollo.

`SUPABASE_URL` y `SUPABASE_ANON_KEY` los pone Supabase solo.

La migración de la fase 3 (`supabase/migrations/20261205110000_fase_3_setlistfm.sql`, con `consumir_limite`) y la de la fase 4 (`20261205140000_fase_4_importar.sql`, con `consumir_limite_de`) tienen que estar aplicadas antes; si no, la función responde 500.

**Desplegar** (desde la raíz del proyecto, con el OK de Ale):

```bash
npx --prefix app supabase functions deploy setlistfm-proxy
```

Si setlist.fm responde 429 (su propio límite), la función espera 1,5 s y reintenta una sola vez; si vuelve a fallar, responde 502.

Esperado: «Deployed Function setlistfm-proxy». `supabase/config.toml` ya lleva `verify_jwt = false` para esta función: la sesión se comprueba dentro con `auth.getUser`, que funciona con las claves de firma nuevas de Supabase.

**Comprobar sin sesión** contra `https://<proyecto>.supabase.co/functions/v1/setlistfm-proxy`:

- `POST` sin `Authorization` → 401.
- `POST` con `Origin: https://evil.example` → 403.
- `GET` → 405.
- `OPTIONS` con `Origin: http://localhost:8085` → 204 con `Access-Control-Allow-Origin: http://localhost:8085`.

La llamada con sesión se prueba desde la app (tarea 6 de la fase 3).

**Errores que puede devolver:** 400 (JSON u operación no válidos), 401 (sin sesión), 403 (origen), 405 (método), 413 (cuerpo de más de 2048 bytes), 429 (límite), 500 (configuración o límite), 502 (setlist.fm falla o tarda más de 8 s). En los logs solo aparecen la operación y el estado de setlist.fm.

### `ai` (fase 4)

Convierte por tandas el texto de la nota en conciertos, festivales y próximos con Claude Haiku 5.5 (`claude-haiku-5-5`), sin que la clave salga del servidor. Exige sesión, valida el cuerpo con zod (hasta 32.768 bytes), pide una salida con esquema JSON fijo que se valida otra vez, trata el texto de la nota como datos (escapado dentro de `<nota>`), limita con `consumir_limite_de('ia')` y solo responde con CORS a los orígenes permitidos. Si Anthropic falla, responde 502 y la app usa el analizador por reglas.

**Secreto (una vez, lo pone Ale):** `ANTHROPIC_API_KEY`, la clave de Anthropic de Encore (con límite de gasto de 5 €/mes en la consola). Se pone en Supabase → *Edge Functions* → *Secrets* o con `npx --prefix app supabase secrets set ANTHROPIC_API_KEY=...` en su propia terminal; nunca pasa por el chat, el repositorio ni la app. `ALLOWED_ORIGINS`, `SUPABASE_URL` y `SUPABASE_ANON_KEY` son los de `setlistfm-proxy`.

La migración de la fase 4 (`supabase/migrations/20261205140000_fase_4_importar.sql`, con `consumir_limite_de` e `importar_lote`) tiene que estar aplicada antes; si no, la función responde 500. Antes de aplicarla se ensaya pegándola en el SQL Editor entre `begin;` y `rollback;` y después `supabase/tests/rls.sql`, que debe terminar en «RLS OK» (121 pasos).

**Desplegar** (con el OK de Ale; `supabase/config.toml` lleva `verify_jwt = false` para esta función, igual que las otras):

```bash
npx --prefix app supabase functions deploy ai
```

Como `setlistfm-proxy` y `fotos-artistas` pasan a usar `consumir_limite_de`, se vuelven a desplegar después de aplicar la migración.

**Comprobar sin sesión** contra `https://<proyecto>.supabase.co/functions/v1/ai`: `POST` sin `Authorization` → 401; `POST` con `Origin: https://evil.example` → 403; `GET` → 405.

**Errores que puede devolver:** 400 (JSON o cuerpo no válidos), 401 (sin sesión), 403 (origen), 405 (método), 413 (cuerpo demasiado grande), 429 (límite), 500 (configuración o límite), 502 (Anthropic falla o tarda más de 60 s, tras un reintento). En los logs solo aparece «ai anthropic <estado>». Cada tanda cuesta como mucho unos 0,004 $ (8192 tokens de salida).

### Migración `emparejar_concierto` («Buscar otra vez» en Por revisar)

`supabase/migrations/20261206100000_emparejar_concierto.sql` crea `emparejar_concierto(p_id, p_concierto, p_canciones)`, que empareja con setlist.fm un concierto en `revisar` (security invoker, solo toca los de quien llama). No hay Edge Function nueva: la app usa `setlistfm-proxy` y esta función SQL.

**Ensayo con ROLLBACK (con el OK de Ale):** en el SQL Editor se pega **TODO** el contenido de la migración entre `begin;` y `rollback;` **en una sola ejecución** (un único *Run*, con las tres partes juntas). En el ensayo anterior la migración se quedó aplicada porque se ejecutó por partes. Después, `supabase/tests/rls.sql` debe terminar en «RLS OK» (121 pasos). Para aplicarla de verdad se pega sin `begin;` ni `rollback;`.

## Límites por uso

Los fija `consumir_limite_de(p_uso)` en SQL (security definer), por usuario y ventana fija; un uso desconocido se rechaza.

| Uso | Lo cuenta | Límite |
| --- | --- | --- |
| `busquedas` | `setlistfm-proxy` (búsqueda normal) | 30 por minuto |
| `importar` | `setlistfm-proxy` con `para_importar: true` | 90 por minuto y 600 al día |
| `fotos` | `fotos-artistas` | 30 por minuto |
| `ia` | `ai` | 20 por hora y 60 al día |
