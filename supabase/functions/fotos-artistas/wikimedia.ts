// Lectura y limpieza de las respuestas de Wikidata (SPARQL) y Wikimedia Commons.
// Módulo puro (sin red ni APIs de Deno): lo importan la Edge Function y las pruebas de Node.

export const USER_AGENT =
  'Encore/0.35 (https://github.com/agr89-design/encore) supabase-edge-function';
export const ANCHO_MINIATURA = 500;
export const MAX_AUTOR = 120;
export const MAX_MBIDS = 10;

const MAX_LICENCIA = 40;
const MAX_LICENCIA_URL = 300;
const MAX_PAGINA_URL = 300;
const MAX_URL = 1000;
const PREFIJO_PAGINA = 'https://commons.wikimedia.org/wiki/File:';

export type FotoLimpia = {
  url: string;
  autor: string | null;
  licencia: string;
  licenciaUrl: string | null;
  paginaUrl: string;
};

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function valorDe(v: unknown): string | null {
  return esObjeto(v) && typeof v.value === 'string' ? v.value : null;
}

// Los mbids ya llegan validados como uuid.
export function consultaSparql(mbids: string[]): string {
  const valores = mbids.map((m) => `"${m}"`).join(' ');
  return `SELECT ?mbid ?img WHERE { VALUES ?mbid { ${valores} } ?item wdt:P434 ?mbid . ?item wdt:P18 ?img }`;
}

const RE_FILEPATH = /^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/(.+)$/;

// De mbid a título «File:<nombre>». Con varias imágenes se queda el título menor.
export function leerSparql(json: unknown): Map<string, string> {
  const salida = new Map<string, string>();
  if (!esObjeto(json) || !esObjeto(json.results) || !Array.isArray(json.results.bindings)) {
    return salida;
  }
  for (const b of json.results.bindings) {
    if (!esObjeto(b)) continue;
    const mbid = valorDe(b.mbid);
    const img = valorDe(b.img);
    if (!mbid || !img) continue;
    const m = RE_FILEPATH.exec(img);
    if (!m) continue;
    let nombre: string;
    try {
      nombre = decodeURIComponent(m[1]);
    } catch {
      continue;
    }
    if (!nombre.trim()) continue;
    const titulo = `File:${nombre}`;
    const previo = salida.get(mbid);
    if (previo === undefined || titulo.localeCompare(previo) < 0) salida.set(mbid, titulo);
  }
  return salida;
}

export function urlImageinfo(titulos: string[]): string {
  const t = titulos.map((x) => encodeURIComponent(x)).join('|');
  return (
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2' +
    '&prop=imageinfo&iiprop=url|extmetadata' +
    `&iiurlwidth=${ANCHO_MINIATURA}` +
    '&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl|License|AttributionRequired' +
    `&titles=${t}`
  );
}

const ENTIDADES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
};

function codigoAChar(n: number): string {
  return Number.isInteger(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff)
    ? String.fromCodePoint(n)
    : '';
}

// Quita etiquetas, descodifica entidades, colapsa espacios y recorta. Nunca devuelve HTML.
export function textoPlano(html: string, max: number): string | null {
  const sinEtiquetas = html.replace(/<[^>]*>/g, '');
  const descodificado = sinEtiquetas.replace(
    /&(?:#x([0-9a-fA-F]{1,6})|#(\d{1,7})|(amp|lt|gt|quot));/g,
    (_m, hex?: string, dec?: string, nombre?: string) => {
      if (hex) return codigoAChar(parseInt(hex, 16));
      if (dec) return codigoAChar(parseInt(dec, 10));
      return ENTIDADES[nombre as string];
    },
  );
  // Una entidad descodificada no puede reintroducir etiquetas: se descartan los < y > sueltos.
  const limpio = descodificado.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  // Se recorta por puntos de código para no partir un par subrogado.
  const recortado = Array.from(limpio).slice(0, max).join('').trim();
  return recortado === '' ? null : recortado;
}

export function licenciaAceptada(codigo: string): 'libre' | 'atribucion' | null {
  if (codigo === 'cc0' || codigo.startsWith('pd')) return 'libre';
  if (/^cc-by(-sa)?-\d(\.\d)?/.test(codigo)) return 'atribucion';
  return null;
}

export function limpiarUrlFoto(u: string): string | null {
  let url: URL;
  try {
    url = new URL(u);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port) return null;
  if (url.hostname !== 'thumb.wikimedia.org' && url.hostname !== 'upload.wikimedia.org') {
    return null;
  }
  return url.origin + url.pathname;
}

export function debeGuardar(estadoHttp: number): boolean {
  return estadoHttp === 200;
}

function esHttp(u: string): boolean {
  try {
    const p = new URL(u).protocol;
    return p === 'https:' || p === 'http:';
  } catch {
    return false;
  }
}

function fotoDePagina(pagina: Record<string, unknown>): FotoLimpia | null {
  if (pagina.missing === true) return null;
  if (!Array.isArray(pagina.imageinfo) || !esObjeto(pagina.imageinfo[0])) return null;
  const info = pagina.imageinfo[0];

  const crudo =
    typeof info.thumburl === 'string' ? info.thumburl : typeof info.url === 'string' ? info.url : '';
  const url = limpiarUrlFoto(crudo);
  if (!url || url.length > MAX_URL) return null;

  const paginaUrl = typeof info.descriptionurl === 'string' ? info.descriptionurl : '';
  if (!paginaUrl.startsWith(PREFIJO_PAGINA) || paginaUrl.length > MAX_PAGINA_URL) return null;

  const meta = esObjeto(info.extmetadata) ? info.extmetadata : {};
  const codigo = (valorDe(meta.License) ?? '').trim().toLowerCase();
  const tipo = licenciaAceptada(codigo);
  if (!tipo) return null;

  const licenciaCruda = valorDe(meta.LicenseShortName);
  const licencia = licenciaCruda ? textoPlano(licenciaCruda, MAX_LICENCIA) : null;
  if (!licencia) return null;

  const autorCrudo = valorDe(meta.Artist);
  const autor = autorCrudo ? textoPlano(autorCrudo, MAX_AUTOR) : null;
  if (tipo === 'atribucion' && !autor) return null;

  const licUrl = valorDe(meta.LicenseUrl)?.trim() ?? '';
  const licenciaUrl = licUrl && licUrl.length <= MAX_LICENCIA_URL && esHttp(licUrl) ? licUrl : null;

  return { url, autor, licencia, licenciaUrl, paginaUrl };
}

// La clave es el título tal como se pidió: se sigue query.normalized (from → to).
export function leerImageinfo(json: unknown): Map<string, FotoLimpia | null> {
  const salida = new Map<string, FotoLimpia | null>();
  if (!esObjeto(json) || !esObjeto(json.query) || !Array.isArray(json.query.pages)) return salida;
  for (const p of json.query.pages) {
    if (!esObjeto(p) || typeof p.title !== 'string') continue;
    salida.set(p.title, fotoDePagina(p));
  }
  if (Array.isArray(json.query.normalized)) {
    for (const n of json.query.normalized) {
      if (!esObjeto(n) || typeof n.from !== 'string' || typeof n.to !== 'string') continue;
      if (salida.has(n.to)) salida.set(n.from, salida.get(n.to) ?? null);
    }
  }
  return salida;
}
