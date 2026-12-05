// Proxy de setlist.fm para Encore (Supabase Edge Function, Deno).
//
// - La clave de setlist.fm solo existe aquí, como secreto SETLISTFM_API_KEY. Nunca llega al cliente.
// - Exige una sesión válida: el token del usuario se comprueba contra Supabase Auth.
// - Solo permite operaciones de una lista blanca, con parámetros validados (zod, sin campos extra).
// - Limita las peticiones por usuario (consumir_limite_de: 'busquedas' o 'importar') y restringe CORS a orígenes permitidos.
// - Solo devuelve los campos que usa la app, ya limpios (limpieza.ts).
//
// Operaciones (fase 3): buscar_concierto (artista + fecha, ciudad o año; paginada) y buscar_festival (nombre + año).

import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { z } from 'npm:zod@4.6.7';
import { aFechaSetlistfm, type BusquedaLimpia, limpiarBusqueda } from './limpieza.ts';

const SETLISTFM_BASE = 'https://api.setlist.fm/rest';
const MAX_CUERPO = 2048; // bytes
const ESPERA_MAXIMA = 8000; // ms

const SETLISTFM_API_KEY = Deno.env.get('SETLISTFM_API_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const ORIGENES = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// ── CORS y respuestas ───────────────────────────────────────
function cabecerasCors(origen: string | null): Record<string, string> {
  const h: Record<string, string> = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Max-Age': '600',
  };
  if (origen && ORIGENES.includes(origen)) h['Access-Control-Allow-Origin'] = origen;
  return h;
}

function respuesta(cuerpo: unknown, estado: number, origen: string | null): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: {
      ...cabecerasCors(origen),
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}

// ── Lista blanca de operaciones ─────────────────────────────
/** 'YYYY-MM-DD' que existe en el calendario, con el año entre 1950 y 2100 (como `conciertos.fecha`). */
function esFechaReal(v: string): boolean {
  const [a, m, d] = v.split('-').map(Number) as [number, number, number];
  if (a < 1950 || a > 2100) return false;
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

const Fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(esFechaReal);
const Nombre = z.string().trim().min(2).max(100);
const Anio = z.number().int().min(1950).max(2100);

const Operacion = z.discriminatedUnion('op', [
  // Conciertos de un artista: por día, por ciudad o por año (al menos uno; día y año no van juntos).
  z
    .object({
      op: z.literal('buscar_concierto'),
      artista: Nombre,
      fecha: Fecha.optional(),
      ciudad: Nombre.optional(),
      anio: Anio.optional(),
      pagina: z.number().int().min(1).max(10).default(1),
      // Búsquedas de la importación: cuentan en su propio límite ('importar'), no en el de 'busquedas'.
      para_importar: z.literal(true).optional(),
    })
    .strict()
    .refine((b) => b.fecha !== undefined || b.ciudad !== undefined || b.anio !== undefined)
    .refine((b) => b.fecha === undefined || b.anio === undefined),
  // Un festival: por recinto (venueName) y, si no hay nada, por gira (tourName).
  z
    .object({
      op: z.literal('buscar_festival'),
      nombre: Nombre,
      anio: Anio,
      pagina: z.number().int().min(1).max(5).default(1),
    })
    .strict(),
]);
type OperacionT = z.infer<typeof Operacion>;

// ── setlist.fm ──────────────────────────────────────────────
/** GET /1.0/search/setlists. Un 404 de setlist.fm significa «sin resultados». */
async function buscarSetlists(params: Record<string, string>): Promise<BusquedaLimpia> {
  const url = new URL(SETLISTFM_BASE + '/1.0/search/setlists');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const pedir = () =>
    fetch(url, {
      headers: { 'x-api-key': SETLISTFM_API_KEY, Accept: 'application/json', 'Accept-Language': 'es' },
      signal: AbortSignal.timeout(ESPERA_MAXIMA),
    });
  let res = await pedir();
  if (res.status === 429) {
    // Límite de setlist.fm: espera un momento y reintenta una sola vez.
    await res.body?.cancel();
    await new Promise((r) => setTimeout(r, 1500));
    res = await pedir();
  }
  if (res.status === 404) {
    await res.body?.cancel();
    return limpiarBusqueda({});
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`setlist.fm ${res.status}`);
  }
  return limpiarBusqueda(await res.json());
}

async function ejecutar(op: OperacionT): Promise<BusquedaLimpia> {
  switch (op.op) {
    case 'buscar_concierto': {
      const params: Record<string, string> = { artistName: op.artista, p: String(op.pagina) };
      if (op.fecha !== undefined) params.date = aFechaSetlistfm(op.fecha);
      if (op.ciudad !== undefined) params.cityName = op.ciudad;
      if (op.anio !== undefined) params.year = String(op.anio);
      return await buscarSetlists(params);
    }
    case 'buscar_festival': {
      const comun = { year: String(op.anio), p: String(op.pagina) };
      const porRecinto = await buscarSetlists({ ...comun, venueName: op.nombre });
      if (porRecinto.total > 0) return porRecinto;
      return await buscarSetlists({ ...comun, tourName: op.nombre });
    }
  }
}

// ── Servidor ────────────────────────────────────────────────
Deno.serve(async (req) => {
  const origen = req.headers.get('Origin');
  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabecerasCors(origen) });
    if (req.method !== 'POST') return respuesta({ error: 'método no permitido' }, 405, origen);
    // Desde un navegador, solo los orígenes permitidos (las apps nativas no envían Origin).
    if (origen && !ORIGENES.includes(origen)) return respuesta({ error: 'origen no permitido' }, 403, origen);
    if (!SETLISTFM_API_KEY || !SUPABASE_URL || !SUPABASE_ANON_KEY) return respuesta({ error: 'configuración incompleta' }, 500, origen);

    // 1 · Sesión válida, comprobada contra Supabase Auth
    const autorizacion = req.headers.get('Authorization') ?? '';
    const token = autorizacion.startsWith('Bearer ') ? autorizacion.slice(7) : '';
    if (!token) return respuesta({ error: 'sin sesión' }, 401, origen);
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: usuario, error: errorUsuario } = await supabase.auth.getUser(token);
    if (errorUsuario || !usuario.user) return respuesta({ error: 'sin sesión' }, 401, origen);

    // 2 · Entrada: tamaño (en bytes), JSON y operación en la lista blanca
    const declarado = Number(req.headers.get('Content-Length') ?? '0');
    if (declarado > MAX_CUERPO) return respuesta({ error: 'petición demasiado grande' }, 413, origen);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.byteLength > MAX_CUERPO) return respuesta({ error: 'petición demasiado grande' }, 413, origen);
    let json: unknown;
    try {
      json = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return respuesta({ error: 'JSON no válido' }, 400, origen);
    }
    const op = Operacion.safeParse(json);
    if (!op.success) return respuesta({ error: 'operación no permitida' }, 400, origen);

    // 3 · Límite de peticiones por usuario, propio de cada uso (fijado en la función SQL):
    //     'importar' si la búsqueda viene de la importación, 'busquedas' en el resto.
    const uso = op.data.op === 'buscar_concierto' && op.data.para_importar === true ? 'importar' : 'busquedas';
    const { data: dentro, error: errorLimite } = await supabase.rpc('consumir_limite_de', { p_uso: uso });
    if (errorLimite) return respuesta({ error: 'error interno' }, 500, origen);
    if (dentro !== true) return respuesta({ error: 'demasiadas peticiones' }, 429, origen);

    // 4 · Llamada a setlist.fm (en los logs, solo la operación y el estado; nunca la clave ni el cuerpo)
    try {
      return respuesta(await ejecutar(op.data), 200, origen);
    } catch (e) {
      const motivo = e instanceof Error && e.message.startsWith('setlist.fm ') ? e.message : 'sin respuesta';
      console.error('setlistfm-proxy', op.data.op, motivo);
      return respuesta({ error: 'setlist.fm no responde' }, 502, origen);
    }
  } catch {
    // Solo un mensaje fijo: nunca el cuerpo, el token, la clave ni la URL de setlist.fm.
    console.error('setlistfm-proxy error interno');
    return respuesta({ error: 'error interno' }, 500, origen);
  }
});
