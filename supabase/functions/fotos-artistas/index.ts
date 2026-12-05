// Fotos de artistas para Encore (Supabase Edge Function, Deno).
//
// - Recibe mbids de MusicBrainz y devuelve la foto de cada artista (Wikidata P18 → Wikimedia Commons).
// - Exige una sesión válida: el token del usuario se comprueba contra Supabase Auth.
// - Caché por usuario en la tabla fotos_artistas (RLS): 90 días con foto, 30 días «sin foto».
// - Peticiones a Wikimedia en serie, con User-Agent propio y gzip. Si algo falla (429, 5xx, tiempo),
//   no se guarda nada y se responde con lo que ya había en caché e `incompleto: true`.
// - Limita las peticiones por usuario con su propio uso (consumir_limite_de('fotos')).
// - No hay secretos nuevos: solo SUPABASE_URL, SUPABASE_ANON_KEY y ALLOWED_ORIGINS.
// - Solo devuelve los campos que usa la app, ya limpios (wikimedia.ts). Nunca HTML.

import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { z } from 'npm:zod@4.6.7';
import {
  consultaSparql,
  debeGuardar,
  type FotoLimpia,
  leerImageinfo,
  leerSparql,
  MAX_MBIDS,
  urlImageinfo,
  USER_AGENT,
} from './wikimedia.ts';

const SPARQL_BASE = 'https://query.wikidata.org/sparql?format=json&query=';
const MAX_CUERPO = 2048; // bytes
const ESPERA_MAXIMA = 8000; // ms
const DIA = 24 * 60 * 60 * 1000;
const VIDA_CON_FOTO = 90 * DIA;
const VIDA_SIN_FOTO = 30 * DIA;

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

// ── Entrada ─────────────────────────────────────────────────
const Mbid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const Entrada = z
  .object({ mbids: z.array(Mbid).min(1).max(MAX_MBIDS) })
  .strict()
  .refine((b) => new Set(b.mbids).size === b.mbids.length);

// ── Caché ───────────────────────────────────────────────────
type FilaCache = {
  artista_mbid: string;
  url: string | null;
  autor: string | null;
  licencia: string | null;
  licencia_url: string | null;
  pagina_url: string | null;
  consultada_en: string;
};

type Resultado = { mbid: string; foto: FotoLimpia | null };

function filaAFoto(f: FilaCache): FotoLimpia | null {
  if (f.url === null || f.licencia === null || f.pagina_url === null) return null;
  return { url: f.url, autor: f.autor, licencia: f.licencia, licenciaUrl: f.licencia_url, paginaUrl: f.pagina_url };
}

/** Pendiente: sin fila, o con la fila caducada (90 días con foto, 30 sin ella). */
function estaPendiente(fila: FilaCache | undefined, ahora: number): boolean {
  if (!fila) return true;
  const consultada = Date.parse(fila.consultada_en);
  if (Number.isNaN(consultada)) return true;
  const vida = fila.url !== null ? VIDA_CON_FOTO : VIDA_SIN_FOTO;
  return ahora - consultada > vida;
}

// ── Wikimedia ───────────────────────────────────────────────
/** GET en serie a Wikimedia. Lanza `Error('<origen> <estado>')` si no da 200; en el log solo va el estado. */
async function pedirJson(url: string, accept: string, origen: string): Promise<unknown> {
  const res = await fetch(url, {
    // Deno ya pide gzip/br en fetch por defecto y descomprime solo (etiqueta de Wikimedia).
    headers: { 'User-Agent': USER_AGENT, Accept: accept },
    signal: AbortSignal.timeout(ESPERA_MAXIMA),
  });
  if (!debeGuardar(res.status)) {
    await res.body?.cancel();
    throw new Error(`${origen} ${res.status}`);
  }
  return await res.json();
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Wikidata debe devolver results.bindings; si no, es una respuesta inesperada y no se guarda nada. */
function sparqlValido(json: unknown): boolean {
  return esObjeto(json) && esObjeto(json.results) && Array.isArray(json.results.bindings);
}

/** Commons devuelve muchos errores con HTTP 200 ({"error":…}); sin query.pages no hay nada que guardar. */
function imageinfoValido(json: unknown): boolean {
  return !esObjeto(json) ? false : !('error' in json) && esObjeto(json.query) && Array.isArray(json.query.pages);
}

/**
 * Foto (o null) de cada mbid pendiente. Commons solo se consulta después de Wikidata y si hay títulos.
 * `omitidos`: mbids cuyo título no vino en la respuesta de Commons (lote parcial): no se guardan.
 */
async function buscarFotos(pendientes: string[]): Promise<{ resultados: Resultado[]; omitidos: boolean }> {
  const jsonSparql = await pedirJson(
    SPARQL_BASE + encodeURIComponent(consultaSparql(pendientes)),
    'application/sparql-results+json',
    'wikidata',
  );
  if (!sparqlValido(jsonSparql)) throw new Error('wikidata 200');
  const sparql = leerSparql(jsonSparql);
  const titulos = [...new Set(sparql.values())];
  let fotos = new Map<string, FotoLimpia | null>();
  if (titulos.length > 0) {
    const jsonCommons = await pedirJson(urlImageinfo(titulos), 'application/json', 'commons');
    if (!imageinfoValido(jsonCommons)) throw new Error('commons 200');
    fotos = leerImageinfo(jsonCommons);
  }
  const resultados: Resultado[] = [];
  let omitidos = false;
  for (const mbid of pendientes) {
    const titulo = sparql.get(mbid);
    if (titulo === undefined) {
      resultados.push({ mbid, foto: null }); // no está en Wikidata o no tiene P18
    } else if (fotos.has(titulo)) {
      resultados.push({ mbid, foto: fotos.get(titulo) ?? null }); // null: sin foto o licencia no aceptada
    } else {
      omitidos = true; // Commons no devolvió esa página: se reintentará en otra carga
    }
  }
  return { resultados, omitidos };
}

// ── Servidor ────────────────────────────────────────────────
Deno.serve(async (req) => {
  const origen = req.headers.get('Origin');
  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabecerasCors(origen) });
    if (req.method !== 'POST') return respuesta({ error: 'método no permitido' }, 405, origen);
    // Desde un navegador, solo los orígenes permitidos (las apps nativas no envían Origin).
    if (origen && !ORIGENES.includes(origen)) return respuesta({ error: 'origen no permitido' }, 403, origen);
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return respuesta({ error: 'configuración incompleta' }, 500, origen);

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
    const userId = usuario.user.id;

    // 2 · Entrada: tamaño (en bytes), JSON y forma estricta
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
    const entrada = Entrada.safeParse(json);
    if (!entrada.success) return respuesta({ error: 'petición no válida' }, 400, origen);
    const mbids = entrada.data.mbids;

    // 3 · Límite de peticiones por usuario, propio de las fotos (uso 'fotos', fijado en la función SQL)
    const { data: dentro, error: errorLimite } = await supabase.rpc('consumir_limite_de', { p_uso: 'fotos' });
    if (errorLimite) return respuesta({ error: 'error interno' }, 500, origen);
    if (dentro !== true) return respuesta({ error: 'demasiadas peticiones' }, 429, origen);

    // 4 · Caché de la usuaria (RLS: solo ve sus filas)
    const { data: filas, error: errorCache } = await supabase
      .from('fotos_artistas')
      .select('artista_mbid,url,autor,licencia,licencia_url,pagina_url,consultada_en')
      .in('artista_mbid', mbids);
    if (errorCache) {
      console.error('fotos-artistas', 'cache');
      return respuesta({ error: 'error interno' }, 500, origen);
    }
    const cache = new Map<string, FilaCache>((filas as FilaCache[]).map((f) => [f.artista_mbid, f]));
    const ahora = Date.now();
    const pendientes = mbids.filter((m) => estaPendiente(cache.get(m), ahora));
    // Lo que ya se sabe: filas frescas.
    const conocidos = new Map<string, FotoLimpia | null>();
    for (const m of mbids) {
      const fila = cache.get(m);
      if (fila && !estaPendiente(fila, ahora)) conocidos.set(m, filaAFoto(fila));
    }
    const salida = (incompleto: boolean) =>
      respuesta(
        {
          fotos: mbids.filter((m) => conocidos.has(m)).map((mbid) => ({ mbid, foto: conocidos.get(mbid) ?? null })),
          incompleto,
        },
        200,
        origen,
      );

    if (pendientes.length === 0) return salida(false);

    // 5 · Wikidata y Commons, en serie. Si algo falla, no se guarda nada.
    // Con filas caducadas, la foto antigua se sigue sirviendo mientras tanto.
    let nuevos: Resultado[];
    let omitidos: boolean;
    try {
      ({ resultados: nuevos, omitidos } = await buscarFotos(pendientes));
    } catch (e) {
      const m = e instanceof Error ? /^(wikidata|commons) (\d{3})$/.exec(e.message) : null;
      console.error('fotos-artistas', m ? m[1] : 'wikimedia', m ? Number(m[2]) : 'sin respuesta');
      for (const p of pendientes) {
        const fila = cache.get(p);
        if (fila) conocidos.set(p, filaAFoto(fila));
      }
      return salida(true);
    }

    // 6 · Guardar una fila por mbid pendiente («sin foto» incluida)
    const consultadaEn = new Date().toISOString();
    const { error: errorGuardado } = nuevos.length === 0 ? { error: null } : await supabase.from('fotos_artistas').upsert(
      nuevos.map(({ mbid, foto }) => ({
        user_id: userId,
        artista_mbid: mbid,
        url: foto?.url ?? null,
        autor: foto?.autor ?? null,
        licencia: foto?.licencia ?? null,
        licencia_url: foto?.licenciaUrl ?? null,
        pagina_url: foto?.paginaUrl ?? null,
        consultada_en: consultadaEn,
      })),
      { onConflict: 'user_id,artista_mbid' },
    );
    if (errorGuardado) console.error('fotos-artistas', 'guardado');
    for (const { mbid, foto } of nuevos) conocidos.set(mbid, foto);
    return salida(errorGuardado !== null || omitidos);
  } catch {
    // Solo un mensaje fijo: nunca los mbids, el token ni el cuerpo.
    console.error('fotos-artistas error interno');
    return respuesta({ error: 'error interno' }, 500, origen);
  }
});
