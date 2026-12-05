import type { Concierto, Fecha, Festival, PrecisionFecha } from '../datos/tipos.ts';
import { aConcierto, mensajeAlGuardar, nuevoDesdeSetlist, type FilaConciertoBD, type NuevoConcierto, type SetlistEncontrado } from './conciertos.ts';
import { aFotoDeFila, aFotosDeFuncion, esIncompleto, type EntradaFoto, type FotoLimpia } from './fotos.ts';
import { aLineasIa, type Existentes, type LineaIa } from './importacion.ts';
import type { LineaNota, MotivoPendiente } from './nota.ts';
import { supabase } from './supabase.ts';

type FilaFestivalBD = {
  id: string;
  nombre: string;
  anio: number;
  inicio: string | null;
  fin: string | null;
  ciudad: string | null;
  valoracion: number | null;
  nota: string | null;
  festival_acompanantes: { acompanantes: { nombre: string } | null }[];
};

const COLUMNAS_CONCIERTO =
  'id, artista, artista_mbid, fecha, fecha_precision, sala, ciudad, pais, estado, valoracion, nota, favorito, festival_id, emparejado, setlistfm_url, ' +
  'canciones(posicion, titulo, en_encore, favorita), concierto_acompanantes(acompanantes(nombre))';
const COLUMNAS_FESTIVAL = 'id, nombre, anio, inicio, fin, ciudad, valoracion, nota, festival_acompanantes(acompanantes(nombre))';

function aFestival(f: FilaFestivalBD): Festival {
  return {
    id: f.id,
    nombre: f.nombre,
    edicion: f.anio,
    inicio: f.inicio ?? undefined,
    fin: f.fin ?? undefined,
    ciudad: f.ciudad ?? '',
    acompanantes: f.festival_acompanantes.flatMap((a) => (a.acompanantes ? [a.acompanantes.nombre] : [])),
    // Hasta la fase 5 (medias estrellas) la app solo muestra 1–5 enteras.
    valoracion: f.valoracion === null ? undefined : (Math.min(5, Math.max(1, Math.round(f.valoracion))) as Festival['valoracion']),
    nota: f.nota ?? undefined,
  };
}

/** Todo lo de la usuaria (RLS limita a sus filas). `conciertos` incluye próximos; `noAsistidos` solo se cuenta. */
export async function leerHistoria(): Promise<{ conciertos: Concierto[]; noAsistidos: number; festivales: Festival[] }> {
  const [c, f] = await Promise.all([
    supabase.from('conciertos').select(COLUMNAS_CONCIERTO).order('fecha').overrideTypes<FilaConciertoBD[], { merge: false }>(),
    supabase.from('festivales').select(COLUMNAS_FESTIVAL).order('anio').overrideTypes<FilaFestivalBD[], { merge: false }>(),
  ]);
  if (c.error) throw new Error('No se ha podido cargar tu historia.');
  if (f.error) throw new Error('No se ha podido cargar tu historia.');
  const todos = c.data.map(aConcierto);
  return {
    conciertos: todos.filter((x) => !x.noAsistido).map(({ noAsistido: _n, ...resto }) => resto),
    noAsistidos: todos.filter((x) => x.noAsistido).length,
    festivales: f.data.map(aFestival),
  };
}

/** Guarda el concierto con sus canciones y acompañantes en una sola llamada; devuelve su id. */
export async function crearConcierto(n: NuevoConcierto): Promise<string> {
  const { data, error } = await supabase.rpc('crear_concierto', {
    p_concierto: n.concierto,
    p_acompanantes: n.acompanantes,
    p_canciones: n.canciones,
  });
  if (error || typeof data !== 'string') throw new Error(mensajeAlGuardar(error));
  return data;
}

/** Empareja con setlist.fm un concierto que está en «revisar»: pone sus datos y su setlist y lo deja emparejado. */
export async function emparejarConcierto(id: string, s: SetlistEncontrado): Promise<void> {
  const { concierto, canciones } = nuevoDesdeSetlist(s, '');
  const { artista: _a, fecha: _f, ...datos } = concierto;
  const { error } = await supabase.rpc('emparejar_concierto', { p_id: id, p_concierto: datos, p_canciones: canciones });
  if (error) throw new Error(mensajeAlGuardar(error));
}

/** Borra un concierto (sus canciones y acompañantes se van con él). Falla si no se borra exactamente una fila. */
export async function borrarConcierto(id: string): Promise<void> {
  const { data, error } = await supabase.from('conciertos').delete().eq('id', id).select('id');
  if (error || !data || data.length !== 1) throw new Error('No se ha podido borrar. Inténtalo otra vez.');
}

/** Caché de fotos de la usuaria (RLS). Un fallo o una fila mal formada no es un error: simplemente no hay foto. */
export async function leerFotos(): Promise<Map<string, EntradaFoto>> {
  const mapa = new Map<string, EntradaFoto>();
  const { data, error } = await supabase
    .from('fotos_artistas')
    .select('artista_mbid, url, autor, licencia, licencia_url, pagina_url, consultada_en')
    .limit(3000);
  if (error || !Array.isArray(data)) return mapa;
  for (const fila of data) {
    const f = aFotoDeFila(fila);
    if (f) mapa.set(f.mbid, { foto: f.foto, consultadaEn: f.consultadaEn });
  }
  return mapa;
}

/** Pide a la función `fotos-artistas` hasta 10 mbids. `null` si falla o hay límite (429): no tiene sentido seguir. */
export async function pedirFotos(
  mbids: string[],
): Promise<{ fotos: { mbid: string; foto: FotoLimpia | null }[]; incompleto: boolean } | null> {
  const { data, error } = await supabase.functions.invoke<unknown>('fotos-artistas', { body: { mbids } });
  if (error) return null;
  return { fotos: aFotosDeFuncion(data), incompleto: esIncompleto(data) };
}

// ── Importar tu nota (fase 4) ──

/** Interpreta una tanda de líneas (≤ TANDA) con la función `ai`. `null` si falla (429 incluido): mandan las reglas. */
export async function interpretarConIa(lineas: LineaNota[]): Promise<LineaIa[] | null> {
  const { data, error } = await supabase.functions.invoke<unknown>('ai', {
    body: { op: 'interpretar_nota', lineas: lineas.map((l) => ({ n: l.n, texto: l.texto, anio_bloque: l.anioBloque })) },
  });
  if (error) return null;
  return aLineasIa(data);
}

// PostgREST devuelve como mucho `max_rows` (1000) filas por petición: se lee por páginas.
const PAGINA = 1000;

async function leerTodo<T>(tabla: string, columnas: string, mensaje: string): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from(tabla)
      .select(columnas)
      .order('id')
      .range(desde, desde + PAGINA - 1)
      .overrideTypes<T[], { merge: false }>();
    if (error || !Array.isArray(data)) throw new Error(mensaje);
    filas.push(...data);
    if (data.length < PAGINA) return filas;
  }
}

/** Lo que ya hay guardado, para no importar dos veces: claves de línea, conciertos de día exacto y festivales. */
export async function leerExistentes(): Promise<Existentes> {
  const mensaje = 'No se ha podido leer lo que ya tienes guardado.';
  const [c, f, p] = await Promise.all([
    leerTodo<{ linea_clave: string | null; artista: string; fecha: Fecha; fecha_precision: PrecisionFecha }>(
      'conciertos',
      'linea_clave, artista, fecha, fecha_precision',
      mensaje,
    ),
    leerTodo<{ linea_clave: string | null; nombre: string; anio: number }>('festivales', 'linea_clave, nombre, anio', mensaje),
    leerTodo<{ linea_clave: string }>('lineas_pendientes', 'linea_clave', mensaje),
  ]);
  const claves = new Set<string>();
  for (const fila of [...c, ...f, ...p]) if (fila.linea_clave) claves.add(fila.linea_clave);
  return {
    claves,
    conciertos: c.filter((x) => x.fecha_precision === 'dia').map((x) => ({ artista: x.artista, fecha: x.fecha })),
    festivales: f.map((x) => ({ nombre: x.nombre, anio: x.anio })),
  };
}

const POR_LOTE = 50;

/** Guarda los elementos con `importar_lote`, de 50 en 50 y en serie. Si falla un trozo, para y lanza. */
export async function guardarLote(elementos: unknown[]): Promise<{ creados: number; yaEstaban: number }> {
  let creados = 0;
  let yaEstaban = 0;
  for (let i = 0; i < elementos.length; i += POR_LOTE) {
    const { data, error } = await supabase.rpc('importar_lote', { p_items: elementos.slice(i, i + POR_LOTE) });
    const r = data as { creados?: unknown; ya_estaban?: unknown } | null;
    if (error || typeof r?.creados !== 'number' || typeof r.ya_estaban !== 'number') {
      throw new Error('No se ha podido guardar. Inténtalo otra vez.');
    }
    creados += r.creados;
    yaEstaban += r.ya_estaban;
  }
  return { creados, yaEstaban };
}

export type LineaPendiente = {
  id: string;
  texto: string;
  motivo: MotivoPendiente;
  artista: string | null;
  fecha: Fecha | null;
  precision: PrecisionFecha | null;
};

/** Líneas de la nota por resolver (solo `estado = 'pendiente'`), de la más antigua a la más nueva. */
export async function leerPendientes(): Promise<LineaPendiente[]> {
  type Fila = { id: string; texto: string; motivo: MotivoPendiente; artista: string | null; fecha: Fecha | null; fecha_precision: PrecisionFecha | null };
  const filas: Fila[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from('lineas_pendientes')
      .select('id, texto, motivo, artista, fecha, fecha_precision')
      .eq('estado', 'pendiente')
      .order('created_at')
      .order('id')
      .range(desde, desde + PAGINA - 1)
      .overrideTypes<Fila[], { merge: false }>();
    if (error || !Array.isArray(data)) throw new Error('No se han podido cargar las líneas pendientes.');
    filas.push(...data);
    if (data.length < PAGINA) break;
  }
  return filas.map((f) => ({
    id: f.id,
    texto: f.texto,
    motivo: f.motivo,
    artista: f.artista,
    fecha: f.fecha,
    precision: f.fecha_precision,
  }));
}

/** Marca una línea pendiente como resuelta o descartada. Falla si no cambia exactamente una fila. */
export async function marcarPendiente(id: string, estado: 'resuelta' | 'descartada'): Promise<void> {
  const { data, error } = await supabase.from('lineas_pendientes').update({ estado }).eq('id', id).select('id');
  if (error || !data || data.length !== 1) throw new Error('No se ha podido actualizar. Inténtalo otra vez.');
}

/** Deja un concierto importado como no emparejado (`emparejado = 'no'`): ya no sale en «revisar». */
export async function dejarSinEmparejar(conciertoId: string): Promise<void> {
  const { data, error } = await supabase.from('conciertos').update({ emparejado: 'no' }).eq('id', conciertoId).select('id');
  if (error || !data || data.length !== 1) throw new Error('No se ha podido actualizar. Inténtalo otra vez.');
}
