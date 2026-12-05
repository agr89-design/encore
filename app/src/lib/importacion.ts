// Lógica pura de la importación de la nota: juntar la respuesta de la IA con las reglas, quitar lo que ya
// está guardado, emparejar con setlist.fm y preparar los elementos de `importar_lote`.
// Sin red ni Supabase (se prueba con `npm test`): no importa setlistfm.ts ni supabase.ts.
import type { Fecha, PrecisionFecha } from '../datos/tipos.ts';
import type { SetlistEncontrado } from './conciertos.ts';
import { esProximo, leerFecha } from './fechas.ts';
import { leerPorReglas, normalizarArtista, type Interpretacion, type LineaNota, type MotivoPendiente } from './nota.ts';

// Misma forma que `LineaIa` de supabase/functions/ai/esquema.ts; se redefine porque la app no importa de supabase/.
export type LineaIa = {
  n: number;
  tipo: 'concierto' | 'festival' | 'ignorar' | 'dudosa';
  nombre: string | null;
  dia: number | null;
  mes: number | null;
  anio: number | null;
  fui: boolean;
  acompanantes: string[];
  comentario: string | null;
};

export type EstadoItem =
  | 'emparejado'
  | 'sin_emparejar'
  | 'proximo'
  | 'no_asistido'
  | 'festival'
  | 'festival_no_asistido'
  | 'pendiente'
  | 'ya_guardado'
  | 'ignorada';

export type ItemImportacion = {
  linea: LineaNota;
  interpretacion: Interpretacion;
  origen: 'ia' | 'reglas';
  estado: EstadoItem;
  setlist: SetlistEncontrado | null;
  /** La revisión puede quitarla. */
  incluir: boolean;
};

export type Existentes = {
  claves: Set<string>;
  conciertos: { artista: string; fecha: Fecha }[];
  festivales: { nombre: string; anio: number }[];
};

// Límites de las tablas (checks de las migraciones). importar_lote aborta el lote entero si un campo no cumple.
const MAX_ARTISTA = 200;
const MAX_NOMBRE_FESTIVAL = 200;
const MAX_ACOMPANANTE = 80;
const MAX_ACOMPANANTES = 30;
const MAX_NOTA = 2000;
const MAX_CLAVE = 300;
const MAX_TEXTO_PENDIENTE = 300;
const MAX_SALA = 200;
const MAX_CIUDAD = 120;
const MAX_PAIS = 80;
const MAX_CANCIONES = 150;
const MAX_TITULO = 300;
const MAX_COMENTARIO_IA = 300;
const ANIO_MIN = 1950;
const ANIO_MAX = 2100;
const FECHA_MIN = '1950-01-01';
const FECHA_MAX = '2100-12-31';

const RE_SETLISTFM_ID = /^[0-9a-f]{4,16}$/;
const RE_MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const RE_URL = /^https:\/\/www\.setlist\.fm\//;
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Quita caracteres de control (Postgres no admite \u0000 en jsonb) y sustitutos sueltos, y recorta
 * a `max` puntos de código (char_length de Postgres), sin partir un emoji.
 */
function limpiar(v: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\p{Cs}/gu, '').trim();
  const puntos = Array.from(t);
  return (puntos.length > max ? puntos.slice(0, max).join('') : t).trim();
}

function textoONulo(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = limpiar(v, max);
  return t === '' ? null : t;
}

function limpiarAcompanantes(lista: readonly unknown[]): string[] {
  return lista
    .map((a) => textoONulo(a, MAX_ACOMPANANTE))
    .filter((a): a is string => a !== null)
    .slice(0, MAX_ACOMPANANTES);
}

const fechaEnRango = (f: Fecha | null): f is Fecha => f !== null && RE_FECHA.test(f) && f >= FECHA_MIN && f <= FECHA_MAX;
const anioEnRango = (a: number | null): a is number => a !== null && Number.isInteger(a) && a >= ANIO_MIN && a <= ANIO_MAX;
const enteroEn = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;

// ── Respuesta de la IA ──

const TIPOS_IA: readonly string[] = ['concierto', 'festival', 'ignorar', 'dudosa'];

/** Comprobación defensiva de la respuesta de la función `ai`: `null` si no tiene la forma; descarta las entradas mal formadas. */
export function aLineasIa(v: unknown): LineaIa[] | null {
  if (!esObjeto(v) || !Array.isArray(v.lineas)) return null;
  const salida: LineaIa[] = [];
  for (const e of v.lineas) {
    if (!esObjeto(e)) continue;
    if (typeof e.n !== 'number' || !Number.isInteger(e.n)) continue;
    if (typeof e.tipo !== 'string' || !TIPOS_IA.includes(e.tipo)) continue;
    salida.push({
      n: e.n,
      tipo: e.tipo as LineaIa['tipo'],
      nombre: textoONulo(e.nombre, MAX_ARTISTA),
      dia: enteroEn(e.dia, 1, 31),
      mes: enteroEn(e.mes, 1, 12),
      anio: enteroEn(e.anio, ANIO_MIN, ANIO_MAX),
      fui: e.fui === true,
      acompanantes: limpiarAcompanantes(Array.isArray(e.acompanantes) ? e.acompanantes : []),
      comentario: textoONulo(e.comentario, MAX_COMENTARIO_IA),
    });
  }
  return salida;
}

/** Fecha de una entrada de la IA: exacta, aproximada (mes o año) o ninguna. `undefined` si es una fecha imposible. */
function fechaDeIa(ia: LineaIa): { fecha: Fecha; precision: PrecisionFecha } | null | undefined {
  if (!anioEnRango(ia.anio)) return null;
  const mes = enteroEn(ia.mes, 1, 12);
  const dia = enteroEn(ia.dia, 1, 31);
  if (mes !== null && dia !== null) {
    const f = leerFecha(`${dia}/${mes}/${ia.anio}`);
    return f === null ? undefined : { fecha: f, precision: 'dia' };
  }
  if (mes !== null) return { fecha: `${ia.anio}-${String(mes).padStart(2, '0')}-01`, precision: 'mes' };
  return { fecha: `${ia.anio}-01-01`, precision: 'anio' };
}

function pendiente(
  motivo: MotivoPendiente,
  artista: string | null,
  f: { fecha: Fecha; precision: PrecisionFecha } | null = null,
): Interpretacion {
  return { tipo: 'pendiente', motivo, artista, fecha: f?.fecha ?? null, precision: f?.precision ?? null };
}

/** Pasa una entrada de la IA a la interpretación de su línea. `null` si no casa (y entonces mandan las reglas). */
export function aInterpretacion(ia: LineaIa, l: LineaNota): Interpretacion | null {
  if (ia.n !== l.n) return null;
  if (ia.tipo === 'ignorar') return { tipo: 'ignorar' };
  const nombre = textoONulo(ia.nombre, MAX_ARTISTA);
  const f = fechaDeIa(ia);
  if (f === undefined) return null;
  if (ia.tipo === 'dudosa') return pendiente('dudosa', nombre, f);
  if (nombre === null) return pendiente('sin_artista', null, f);
  const acompanantes = limpiarAcompanantes(ia.acompanantes);
  const comentario = textoONulo(ia.comentario, MAX_COMENTARIO_IA);
  if (ia.tipo === 'festival') {
    if (!anioEnRango(ia.anio)) return pendiente('sin_fecha', nombre);
    return { tipo: 'festival', nombre, anio: ia.anio, fui: ia.fui, acompanantes, comentario };
  }
  if (f === null) return pendiente('sin_fecha', nombre);
  if (f.precision !== 'dia') return pendiente('fecha_aproximada', nombre, f);
  return { tipo: 'concierto', artista: nombre, fecha: f.fecha, fui: ia.fui, acompanantes, comentario };
}

function estadoInicial(i: Interpretacion, hoy: Fecha): EstadoItem {
  switch (i.tipo) {
    case 'ignorar':
      return 'ignorada';
    case 'pendiente':
      return 'pendiente';
    case 'festival':
      return i.fui ? 'festival' : 'festival_no_asistido';
    case 'concierto':
      if (esProximo(i.fecha, hoy)) return 'proximo';
      return i.fui ? 'sin_emparejar' : 'no_asistido';
  }
}

/** Un item por línea y en su orden: la IA donde dio una entrada válida para esa línea; si no, las reglas. */
export function combinar(lineas: LineaNota[], respuestaIa: LineaIa[] | null, hoy: Fecha): ItemImportacion[] {
  const porN = new Map<number, LineaIa[]>();
  for (const e of respuestaIa ?? []) {
    const lista = porN.get(e.n);
    if (lista) lista.push(e);
    else porN.set(e.n, [e]);
  }
  return lineas.map((l) => {
    let interpretacion: Interpretacion | null = null;
    for (const e of porN.get(l.n) ?? []) {
      interpretacion = aInterpretacion(e, l);
      if (interpretacion) break;
    }
    const origen = interpretacion ? 'ia' : 'reglas';
    const final = interpretacion ?? leerPorReglas(l, hoy);
    const estado = estadoInicial(final, hoy);
    return { linea: l, interpretacion: final, origen, estado, setlist: null, incluir: estado !== 'ignorada' && estado !== 'festival_no_asistido' };
  });
}

/** Pasa una línea que la IA ignoró a pendiente `dudosa` (con su texto original) y la incluye. Otros estados, sin cambios. */
export function incluirIgnorada(item: ItemImportacion): ItemImportacion {
  if (item.estado !== 'ignorada') return item;
  return {
    ...item,
    interpretacion: { tipo: 'pendiente', motivo: 'dudosa', artista: null, fecha: null, precision: null },
    estado: 'pendiente',
    incluir: true,
  };
}

// ── Lo que ya está guardado ──

/** Separa las líneas cuya clave ya está guardada (no hace falta gastar IA en ellas) de las nuevas. */
export function separarPorClave(
  lineas: LineaNota[],
  claves: ReadonlySet<string>,
): { conocidas: LineaNota[]; nuevas: LineaNota[] } {
  const conocidas: LineaNota[] = [];
  const nuevas: LineaNota[] = [];
  for (const l of lineas) (claves.has(l.clave) ? conocidas : nuevas).push(l);
  return { conocidas, nuevas };
}

/** Marca `ya_guardado` (y fuera del lote) lo que ya está: por clave de línea, por artista y día, o por festival y año. */
export function marcarYaGuardados(items: ItemImportacion[], existentes: Existentes): ItemImportacion[] {
  const conciertos = new Set(existentes.conciertos.map((c) => `${normalizarArtista(c.artista)}|${c.fecha}`));
  const festivales = new Set(existentes.festivales.map((f) => `${normalizarArtista(f.nombre)}|${f.anio}`));
  return items.map((item) => {
    // Una ignorada solo se marca si su clave ya está guardada (líneas que se interpretaron antes de otra forma).
    if (item.estado === 'ignorada' && !existentes.claves.has(item.linea.clave)) return item;
    const i = item.interpretacion;
    const ya =
      existentes.claves.has(item.linea.clave) ||
      (i.tipo === 'concierto' && conciertos.has(`${normalizarArtista(i.artista)}|${i.fecha}`)) ||
      (i.tipo === 'festival' && festivales.has(`${normalizarArtista(i.nombre)}|${i.anio}`));
    return ya ? { ...item, estado: 'ya_guardado', incluir: false } : item;
  });
}

// ── Emparejar con setlist.fm ──

/** El único resultado del mismo artista (normalizado); con ninguno o con varios, `null`. */
export function elegirSetlist(artista: string, setlists: SetlistEncontrado[]): SetlistEncontrado | null {
  const clave = normalizarArtista(artista);
  const mismos = setlists.filter((s) => normalizarArtista(s.artista.nombre) === clave);
  return mismos.length === 1 ? mismos[0] : null;
}

/** Errores seguidos (que no sean 429) tras los cuales se deja de buscar en esa lectura. */
export const MAX_ERRORES_SEGUIDOS = 5;

/**
 * Busca, uno tras otro, el setlist de cada `sin_emparejar`. Un 429 (propiedad `estado` del error) corta y deja
 * los restantes sin emparejar. Otro error deja ese item sin emparejar y se cuenta en `fallidas`; tras
 * MAX_ERRORES_SEGUIDOS seguidos también corta (motivo `errores`). La espera entre búsquedas la pone `buscar`.
 */
export async function emparejar(
  items: ItemImportacion[],
  buscar: (artista: string, fecha: Fecha) => Promise<SetlistEncontrado[]>,
  alAvanzar: (hechos: number, total: number) => void,
): Promise<{ items: ItemImportacion[]; cortado: boolean; motivo: 'limite' | 'errores' | null; fallidas: number }> {
  const salida = [...items];
  const indices = salida.flatMap((item, i) => (item.estado === 'sin_emparejar' ? [i] : []));
  let hechos = 0;
  let fallidas = 0;
  let seguidos = 0;
  for (const i of indices) {
    const item = salida[i];
    const interp = item.interpretacion;
    if (interp.tipo !== 'concierto') continue;
    try {
      const elegido = elegirSetlist(interp.artista, await buscar(interp.artista, interp.fecha));
      if (elegido) salida[i] = { ...item, estado: 'emparejado', setlist: elegido };
      seguidos = 0;
    } catch (e) {
      if (esObjeto(e) && e.estado === 429) return { items: salida, cortado: true, motivo: 'limite', fallidas };
      fallidas++;
      seguidos++;
      if (seguidos >= MAX_ERRORES_SEGUIDOS) return { items: salida, cortado: true, motivo: 'errores', fallidas };
    }
    hechos++;
    alAvanzar(hechos, indices.length);
  }
  return { items: salida, cortado: false, motivo: null, fallidas };
}

// ── Elementos de importar_lote ──

function claveDe(l: LineaNota): string | null {
  return textoONulo(l.clave, MAX_CLAVE) ?? textoONulo(l.texto, MAX_CLAVE);
}

function elementoPendiente(
  item: ItemImportacion,
  clave: string,
  motivo: MotivoPendiente,
  artista: string | null,
  fecha: Fecha | null,
  precision: PrecisionFecha | null,
): Objeto | null {
  const texto = textoONulo(item.linea.texto, MAX_TEXTO_PENDIENTE);
  if (texto === null) return null;
  const conFecha = fechaEnRango(fecha);
  return {
    tipo: 'pendiente',
    linea_clave: clave,
    texto,
    motivo,
    artista: textoONulo(artista, MAX_ARTISTA),
    fecha: conFecha ? fecha : null,
    fecha_precision: conFecha ? (precision ?? 'dia') : null,
  };
}

function aElemento(item: ItemImportacion): Objeto | null {
  const clave = claveDe(item.linea);
  if (clave === null) return null;
  const i = item.interpretacion;
  switch (i.tipo) {
    case 'ignorar':
      return null;
    case 'pendiente':
      return elementoPendiente(item, clave, i.motivo, i.artista, i.fecha, i.precision);
    case 'festival': {
      const nombre = textoONulo(i.nombre, MAX_NOMBRE_FESTIVAL);
      if (nombre === null) return elementoPendiente(item, clave, 'sin_artista', null, null, null);
      if (!anioEnRango(i.anio)) return elementoPendiente(item, clave, 'sin_fecha', nombre, null, null);
      return {
        tipo: 'festival',
        linea_clave: clave,
        nombre,
        anio: i.anio,
        nota: textoONulo(i.comentario, MAX_NOTA),
        acompanantes: limpiarAcompanantes(i.acompanantes),
      };
    }
    case 'concierto': {
      // Los datos de setlist.fm solo si el id cumple el check de la tabla.
      const s = item.setlist && RE_SETLISTFM_ID.test(item.setlist.id) ? item.setlist : null;
      const artista = textoONulo(s?.artista.nombre, MAX_ARTISTA) ?? textoONulo(i.artista, MAX_ARTISTA);
      if (!fechaEnRango(i.fecha)) return elementoPendiente(item, clave, 'sin_fecha', artista, null, null);
      if (artista === null) return elementoPendiente(item, clave, 'sin_artista', null, i.fecha, 'dia');
      const setlistfmId = s?.id ?? null;
      const url = s?.url && s.url.length <= MAX_CLAVE && RE_URL.test(s.url) ? s.url : null;
      const mbid = s?.artista.mbid?.toLowerCase() ?? null;
      const sinFui = item.estado === 'proximo' || item.estado === 'no_asistido';
      return {
        tipo: 'concierto',
        linea_clave: clave,
        artista,
        fecha: i.fecha,
        sala: textoONulo(s?.sala, MAX_SALA),
        ciudad: textoONulo(s?.ciudad, MAX_CIUDAD),
        pais: textoONulo(s?.pais, MAX_PAIS),
        setlistfm_id: setlistfmId,
        setlistfm_url: url,
        artista_mbid: mbid && RE_MBID.test(mbid) ? mbid : null,
        estado: item.estado === 'no_asistido' ? 'no_asistido' : 'asistido',
        emparejado: setlistfmId ? 'si' : sinFui ? 'no' : 'revisar',
        nota: textoONulo(i.comentario, MAX_NOTA),
        acompanantes: limpiarAcompanantes(i.acompanantes),
        canciones: s
          ? s.canciones
              .map((c) => ({ titulo: textoONulo(c.titulo, MAX_TITULO), en_encore: c.enEncore === true }))
              .filter((c): c is { titulo: string; en_encore: boolean } => c.titulo !== null)
              .slice(0, MAX_CANCIONES)
          : [],
      };
    }
  }
}

/** Elementos para `importar_lote` (solo los `incluir`), limpios y recortados a los límites de las tablas. */
export function aElementosLote(items: ItemImportacion[]): unknown[] {
  return items.filter((item) => item.incluir).flatMap((item) => {
    const e = aElemento(item);
    return e ? [e] : [];
  });
}

// ── Resumen ──

export function resumen(items: ItemImportacion[]): {
  total: number;
  entendidas: number;
  conciertos: number;
  festivales: number;
  proximos: number;
  revisar: number;
  noAsistidos: number;
  yaGuardados: number;
  ignoradas: number;
  quitadas: number;
} {
  // Los recuentos son de lo que se va a guardar: lo quitado en la revisión no cuenta (las ya guardadas sí se muestran).
  const vivos = items.filter((i) => i.incluir || i.estado === 'ya_guardado');
  const cuenta = (lista: ItemImportacion[], ...estados: EstadoItem[]) => lista.filter((i) => estados.includes(i.estado)).length;
  const ignoradas = cuenta(items, 'ignorada');
  return {
    total: items.length,
    entendidas: items.length - cuenta(items, 'pendiente') - ignoradas,
    conciertos: cuenta(vivos, 'emparejado', 'sin_emparejar'),
    festivales: cuenta(vivos, 'festival'),
    proximos: cuenta(vivos, 'proximo'),
    revisar: cuenta(vivos, 'pendiente', 'sin_emparejar'),
    noAsistidos: cuenta(vivos, 'no_asistido', 'festival_no_asistido'),
    yaGuardados: cuenta(items, 'ya_guardado'),
    ignoradas,
    quitadas: items.filter((i) => !i.incluir && i.estado !== 'ya_guardado' && i.estado !== 'ignorada').length,
  };
}
