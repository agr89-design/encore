// Fotos de artistas: lectura de la caché (tabla `fotos_artistas`) y de la respuesta de la Edge Function
// `fotos-artistas`. La app nunca habla con Wikidata ni con Commons; todo lo que llega se revalida aquí.

/** Misma forma que la que devuelve la función (la app no importa de `supabase/`). */
export type FotoLimpia = {
  url: string;
  autor: string | null;
  licencia: string;
  licenciaUrl: string | null;
  paginaUrl: string;
};

export type EntradaFoto = { foto: FotoLimpia | null; consultadaEn: string };

const DIA = 86_400_000;
const VIDA_CON_FOTO = 90 * DIA;
const VIDA_SIN_FOTO = 30 * DIA;

// Mismas reglas que el check de la tabla.
const URL_FOTO = /^https:\/\/(thumb|upload)\.wikimedia\.org\/[^?#\s]+$/;
const URL_PAGINA = /^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^\s]+$/;
const URL_LICENCIA = /^https?:\/\/[^\s]+$/;
const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function texto(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : null;
}

function aFotoLimpia(v: unknown): FotoLimpia | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const url = texto(o.url, 1000);
  const licencia = texto(o.licencia, 40);
  const paginaUrl = texto(o.paginaUrl, 300);
  if (!url || !URL_FOTO.test(url) || !licencia || !paginaUrl || !URL_PAGINA.test(paginaUrl)) return null;
  const licenciaUrl = texto(o.licenciaUrl, 300);
  return {
    url,
    autor: texto(o.autor, 120),
    licencia,
    licenciaUrl: licenciaUrl && URL_LICENCIA.test(licenciaUrl) ? licenciaUrl : null,
    paginaUrl,
  };
}

/** Una fila de `fotos_artistas`; descarta lo mal formado. Sin `url` es un «sin foto». */
export function aFotoDeFila(f: unknown): { mbid: string; foto: FotoLimpia | null; consultadaEn: string } | null {
  if (typeof f !== 'object' || f === null) return null;
  const o = f as Record<string, unknown>;
  if (typeof o.artista_mbid !== 'string' || !MBID.test(o.artista_mbid)) return null;
  if (typeof o.consultada_en !== 'string') return null;
  if (o.url === null) return { mbid: o.artista_mbid, foto: null, consultadaEn: o.consultada_en };
  const foto = aFotoLimpia({
    url: o.url,
    autor: o.autor,
    licencia: o.licencia,
    licenciaUrl: o.licencia_url,
    paginaUrl: o.pagina_url,
  });
  return foto ? { mbid: o.artista_mbid, foto, consultadaEn: o.consultada_en } : null;
}

/** Respuesta de la función: `{ fotos: [{ mbid, foto }] }`. Lo que no cuadra se descarta. */
export function aFotosDeFuncion(v: unknown): { mbid: string; foto: FotoLimpia | null }[] {
  if (typeof v !== 'object' || v === null) return [];
  const fotos = (v as { fotos?: unknown }).fotos;
  if (!Array.isArray(fotos)) return [];
  const salida: { mbid: string; foto: FotoLimpia | null }[] = [];
  for (const e of fotos) {
    if (typeof e !== 'object' || e === null) continue;
    const { mbid, foto } = e as { mbid?: unknown; foto?: unknown };
    if (typeof mbid !== 'string' || !MBID.test(mbid)) continue;
    if (foto === null) salida.push({ mbid, foto: null });
    else {
      const limpia = aFotoLimpia(foto);
      if (limpia) salida.push({ mbid, foto: limpia });
    }
  }
  return salida;
}

/** `true` si la función avisa de que no pudo consultar Wikimedia del todo. */
export function esIncompleto(v: unknown): boolean {
  return typeof v === 'object' && v !== null && (v as { incompleto?: unknown }).incompleto === true;
}

/** Únicos y sin fila vigente: 90 días con foto, 30 sin ella (como la función). */
export function mbidsPendientes(mbids: string[], cache: Map<string, EntradaFoto>, ahora: Date): string[] {
  const salida: string[] = [];
  for (const m of new Set(mbids)) {
    if (!MBID.test(m)) continue;
    const e = cache.get(m);
    const t = e ? Date.parse(e.consultadaEn) : NaN;
    const vida = e?.foto ? VIDA_CON_FOTO : VIDA_SIN_FOTO;
    if (!e || Number.isNaN(t) || ahora.getTime() - t > vida) salida.push(m);
  }
  return salida;
}

export function trozos<T>(xs: T[], n: number): T[][] {
  const salida: T[][] = [];
  for (let i = 0; i < xs.length; i += n) salida.push(xs.slice(i, i + n));
  return salida;
}
