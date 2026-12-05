import type { Concierto, Festival } from '../datos/tipos.ts';
import { aConcierto, mensajeAlGuardar, type FilaConciertoBD, type NuevoConcierto } from './conciertos.ts';
import { aFotoDeFila, aFotosDeFuncion, esIncompleto, type EntradaFoto, type FotoLimpia } from './fotos.ts';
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
