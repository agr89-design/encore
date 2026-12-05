// IA de Encore para interpretar la nota (Supabase Edge Function, Deno).
//
// - La clave de Anthropic solo existe aquí, como secreto ANTHROPIC_API_KEY. Nunca llega al cliente ni a los logs.
// - Exige una sesión válida: el token del usuario se comprueba contra Supabase Auth.
// - Solo admite la operación interpretar_nota, con parámetros validados (zod, sin campos extra).
// - Limita los usos por usuario (consumir_limite_de('ia')) y restringe CORS a orígenes permitidos.
// - El texto de la nota es entrada no confiable: va como datos, la salida tiene esquema fijo y se valida.
//
// Operación (fase 4): interpretar_nota, con hasta 40 líneas por tanda.

import Anthropic from 'npm:@anthropic-ai/sdk@1.17.0';
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { z } from 'npm:zod@4.6.7';
import {
  ESQUEMA_SALIDA,
  MAX_LARGO_LINEA,
  MAX_LINEAS_TANDA,
  MAX_TOKENS,
  MODELO,
  mensajeUsuario,
  PROMPT_SISTEMA,
  validarSalidaIa,
} from './esquema.ts';

const MAX_CUERPO = 32_768; // bytes

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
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
const Linea = z
  .object({
    n: z.number().int().min(1).max(1500),
    texto: z.string().min(1).max(MAX_LARGO_LINEA),
    anio_bloque: z.number().int().min(1950).max(2100).nullable(),
  })
  .strict();

const Operacion = z
  .object({
    op: z.literal('interpretar_nota'),
    lineas: z.array(Linea).min(1).max(MAX_LINEAS_TANDA),
  })
  .strict()
  .refine((b) => new Set(b.lineas.map((l) => l.n)).size === b.lineas.length);

// ── Anthropic ───────────────────────────────────────────────
// Cliente perezoso: se crea en la primera petición, ya comprobada la configuración. Sin logs del SDK.
let cliente: Anthropic | null = null;
function anthropic(): Anthropic {
  return (cliente ??= new Anthropic({ apiKey: ANTHROPIC_API_KEY, maxRetries: 1, timeout: 60_000, logLevel: 'off' }));
}

class IaNoDisponible extends Error {}

/** Pide la interpretación a Haiku y devuelve el texto JSON de la respuesta (o lanza IaNoDisponible). */
async function interpretar(lineas: z.infer<typeof Linea>[]): Promise<string> {
  const respuestaIa = await anthropic().messages.create({
    model: MODELO,
    max_tokens: MAX_TOKENS,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema: ESQUEMA_SALIDA } },
    system: PROMPT_SISTEMA,
    messages: [{ role: 'user', content: mensajeUsuario(lineas) }],
  });
  if (respuestaIa.stop_reason !== 'end_turn') throw new IaNoDisponible();
  for (const bloque of respuestaIa.content) {
    if (bloque.type === 'text') return bloque.text;
  }
  throw new IaNoDisponible();
}

// ── Servidor ────────────────────────────────────────────────
Deno.serve(async (req) => {
  const origen = req.headers.get('Origin');
  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabecerasCors(origen) });
    if (req.method !== 'POST') return respuesta({ error: 'método no permitido' }, 405, origen);
    // Desde un navegador, solo los orígenes permitidos (las apps nativas no envían Origin).
    if (origen && !ORIGENES.includes(origen)) return respuesta({ error: 'origen no permitido' }, 403, origen);
    if (!ANTHROPIC_API_KEY || !SUPABASE_URL || !SUPABASE_ANON_KEY) return respuesta({ error: 'configuración incompleta' }, 500, origen);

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

    // 2 · Entrada: tamaño (en bytes), JSON y operación validada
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

    // 3 · Límite de usos de la IA por usuario (20 por hora y 60 por día, fijado en la función SQL)
    const { data: dentro, error: errorLimite } = await supabase.rpc('consumir_limite_de', { p_uso: 'ia' });
    if (errorLimite) return respuesta({ error: 'error interno' }, 500, origen);
    if (dentro !== true) return respuesta({ error: 'demasiadas peticiones' }, 429, origen);

    // 4 · Llamada a Anthropic (en los logs, solo textos fijos y el estado; nunca la nota, el cuerpo ni la clave)
    try {
      const texto = await interpretar(op.data.lineas);
      const salida = JSON.parse(texto);
      const lineas = validarSalidaIa(salida, new Set(op.data.lineas.map((l) => l.n)));
      return respuesta({ lineas }, 200, origen);
    } catch (e) {
      const estado = e instanceof Anthropic.APIError ? (e.status ?? 0) : 0;
      console.error('ai', 'anthropic', estado);
      return respuesta({ error: 'ia no disponible' }, 502, origen);
    }
  } catch {
    // Solo un mensaje fijo: nunca el cuerpo, el token ni la clave.
    console.error('ai error interno');
    return respuesta({ error: 'error interno' }, 500, origen);
  }
});
