# Encore — Despliegue

Ninguna clave secreta va en la app: solo `EXPO_PUBLIC_SUPABASE_URL` y la clave **publicable** de Supabase. La clave de setlist.fm vive en los secretos de Supabase y solo la lee la Edge Function.

## Edge Functions

### `setlistfm-proxy` (fase 3)

Busca setlists en setlist.fm sin que la clave salga del servidor. Solo acepta dos operaciones (`buscar_concierto` y `buscar_festival`), exige sesión, limita a 30 peticiones por minuto y usuario (`consumir_limite`) y solo responde con CORS a los orígenes permitidos.

**Secretos (una vez, los pone Ale):** Supabase → *Edge Functions* → *Secrets*:

- `SETLISTFM_API_KEY` — la clave de la API de setlist.fm (se pega en el panel; no va al repositorio ni a ningún otro sitio).
- `ALLOWED_ORIGINS` — `http://localhost:8085` (la web en desarrollo). Cuando haya web publicada, se añade su URL separada por comas, sin quitar la de desarrollo.

`SUPABASE_URL` y `SUPABASE_ANON_KEY` los pone Supabase solo.

La migración de la fase 3 (`supabase/migrations/20261205110000_fase_3_setlistfm.sql`, con `consumir_limite`) tiene que estar aplicada antes; si no, la función responde 500.

**Desplegar** (desde la raíz del proyecto, con el OK de Ale):

```bash
npx --prefix app supabase functions deploy setlistfm-proxy
```

Esperado: «Deployed Function setlistfm-proxy». `supabase/config.toml` ya lleva `verify_jwt = false` para esta función: la sesión se comprueba dentro con `auth.getUser`, que funciona con las claves de firma nuevas de Supabase.

**Comprobar sin sesión** contra `https://<proyecto>.supabase.co/functions/v1/setlistfm-proxy`:

- `POST` sin `Authorization` → 401.
- `POST` con `Origin: https://evil.example` → 403.
- `GET` → 405.
- `OPTIONS` con `Origin: http://localhost:8085` → 204 con `Access-Control-Allow-Origin: http://localhost:8085`.

La llamada con sesión se prueba desde la app (tarea 6 de la fase 3).

**Errores que puede devolver:** 400 (JSON u operación no válidos), 401 (sin sesión), 403 (origen), 405 (método), 413 (cuerpo de más de 2048 bytes), 429 (límite), 500 (configuración o límite), 502 (setlist.fm falla o tarda más de 8 s). En los logs solo aparecen la operación y el estado de setlist.fm.
