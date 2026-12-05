// Lógica pura del proxy de setlist.fm: limpia las respuestas de búsqueda de setlists.
// Sin imports ni APIs de Deno: la cargan la Edge Function y las pruebas de la app (`npm test`).
//
// Solo salen del proxy los campos que usa la app, recortados y con tipos comprobados.

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, max) : null);
const entero = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);

export type CancionLimpia = { titulo: string; enEncore: boolean };
export type SetlistLimpio = {
  id: string;
  url: string | null;
  fecha: string; // YYYY-MM-DD
  artista: { nombre: string; mbid: string | null };
  sala: string | null;
  ciudad: string | null;
  pais: string | null;
  gira: string | null;
  canciones: CancionLimpia[];
};
export type BusquedaLimpia = { setlists: SetlistLimpio[]; total: number; pagina: number };

export const MAX_CANCIONES = 150;
export const MAX_RESULTADOS = 20;

const ID = /^[0-9a-f]{4,16}$/;
const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PREFIJO_URL = 'https://www.setlist.fm/';

/** 'YYYY-MM-DD' → 'dd-MM-yyyy' (el formato de fecha de setlist.fm). */
export function aFechaSetlistfm(fecha: string): string {
  const [a, m, d] = fecha.split('-');
  return `${d}-${m}-${a}`;
}

/** 'dd-MM-yyyy' → 'YYYY-MM-DD', solo si es una fecha real del calendario. */
function aFechaIso(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(v);
  if (!m) return null;
  const d = Number(m[1]);
  const mes = Number(m[2]);
  const a = Number(m[3]);
  // Mismo rango que el check de `conciertos.fecha` en la base de datos.
  if (a < 1950 || a > 2100) return null;
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function canciones(sets: unknown): CancionLimpia[] {
  const resultado: CancionLimpia[] = [];
  for (const set of lista(esObjeto(sets) ? sets.set : null).filter(esObjeto)) {
    const enEncore = typeof set.encore === 'number' && set.encore >= 1;
    for (const c of lista(set.song).filter(esObjeto)) {
      if (c.tape === true) continue;
      const titulo = texto(c.name, 300);
      if (titulo === null) continue;
      resultado.push({ titulo, enEncore });
      if (resultado.length >= MAX_CANCIONES) return resultado;
    }
  }
  return resultado;
}

function limpiarSetlist(s: Objeto): SetlistLimpio | null {
  const id = typeof s.id === 'string' && ID.test(s.id) ? s.id : null;
  const fecha = aFechaIso(s.eventDate);
  const artista = esObjeto(s.artist) ? s.artist : {};
  const nombre = texto(artista.name, 200);
  if (id === null || fecha === null || nombre === null) return null;
  // La BD solo acepta mbid en minúsculas: se normaliza antes de validar.
  const mbidBruto = typeof artista.mbid === 'string' ? artista.mbid.toLowerCase() : '';
  const mbid = MBID.test(mbidBruto) ? mbidBruto : null;
  const sala = esObjeto(s.venue) ? s.venue : {};
  const ciudad = esObjeto(sala.city) ? sala.city : {};
  const pais = esObjeto(ciudad.country) ? ciudad.country : {};
  const gira = esObjeto(s.tour) ? s.tour : {};
  return {
    id,
    url: typeof s.url === 'string' && s.url.startsWith(PREFIJO_URL) && s.url.length <= 300 ? s.url : null,
    fecha,
    artista: { nombre, mbid },
    sala: texto(sala.name, 200),
    ciudad: texto(ciudad.name, 120),
    pais: texto(pais.name, 80),
    gira: texto(gira.name, 200),
    canciones: canciones(s.sets),
  };
}

/** Respuesta de /search/setlists → como mucho 20 setlists limpios, con el total y la página. */
export function limpiarBusqueda(json: unknown): BusquedaLimpia {
  const r = esObjeto(json) ? json : {};
  const setlists = lista(r.setlist)
    .filter(esObjeto)
    .map(limpiarSetlist)
    .filter((s): s is SetlistLimpio => s !== null)
    .slice(0, MAX_RESULTADOS);
  return { setlists, total: entero(r.total), pagina: entero(r.page) };
}
