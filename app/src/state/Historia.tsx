import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Concierto, Festival, Proximo } from '../datos/tipos.ts';
import { separarPorFecha } from '../lib/conciertos.ts';
import { leerFotos, leerHistoria, leerPendientes, pedirFotos, type LineaPendiente } from '../lib/datos.ts';
import { mbidsPendientes, trozos, type EntradaFoto, type FotoLimpia } from '../lib/fotos.ts';
import { hoyLocal } from '../lib/fechas.ts';

type ValorHistoria = {
  /** Solo la historia: sin próximos ni no asistidos. */
  conciertos: Concierto[];
  proximos: Proximo[];
  festivales: Festival[];
  cargando: boolean;
  error: string | null;
  recargar: () => Promise<void>;
  /** Un concierto completo por id, de la historia o de los próximos (para la ficha). */
  buscarConcierto: (id: string) => Concierto | undefined;
  /** Foto del artista por su mbid, si la hay (llega después de la historia). */
  fotoDe: (mbid?: string) => FotoLimpia | undefined;
  /** Una por mbid con foto, ordenadas por artista (para Créditos). */
  fotos: { artista: string; mbid: string; foto: FotoLimpia }[];
  /** Líneas de la nota sin entender, por resolver. Si fallan al leerse, vacío (sin tocar `error`). */
  pendientes: LineaPendiente[];
  /** Conciertos importados (historia y próximos) a revisar contra setlist.fm. */
  sinEmparejar: Concierto[];
};

/** Carga las fotos tras la historia: caché primero y, de lo pendiente, de 10 en 10 y en serie. Nunca lanza. */
async function cargarFotos(conciertos: Concierto[], vigente: () => boolean, poner: (c: Map<string, EntradaFoto>) => void) {
  try {
    const cache = await leerFotos();
    if (!vigente()) return;
    poner(new Map(cache));
    const pendientes = mbidsPendientes(
      conciertos.flatMap((c) => (c.artistaMbid ? [c.artistaMbid] : [])),
      cache,
      new Date(),
    );
    for (const lote of trozos(pendientes, 10)) {
      const nuevas = await pedirFotos(lote);
      if (nuevas === null || !vigente()) return;
      const ahora = new Date().toISOString();
      for (const n of nuevas.fotos) cache.set(n.mbid, { foto: n.foto, consultadaEn: ahora });
      poner(new Map(cache));
      // Wikimedia caída: sin entradas e incompleto, no se siguen lanzando lotes.
      if (nuevas.incompleto && nuevas.fotos.length === 0) return;
    }
  } catch {
    // Las fotos son un extra: un fallo no toca `error`.
  }
}

const Contexto = createContext<ValorHistoria | null>(null);

export function HistoriaProvider({ children }: { children: ReactNode }) {
  const [conciertos, setConciertos] = useState<Concierto[]>([]);
  const [proximos, setProximos] = useState<Proximo[]>([]);
  const [proximosCompletos, setProximosCompletos] = useState<Concierto[]>([]);
  const [festivales, setFestivales] = useState<Festival[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cacheFotos, setCacheFotos] = useState<Map<string, EntradaFoto>>(new Map());
  const [conciertosTodos, setConciertosTodos] = useState<Concierto[]>([]);
  const [pendientes, setPendientes] = useState<LineaPendiente[]>([]);
  // Cuenta de cargas: una carga de fotos vieja no pisa a una más reciente.
  const carga = useRef(0);

  const recargar = useCallback(async () => {
    const esta = ++carga.current;
    setCargando(true);
    // En paralelo con la historia; un fallo (p. ej. tabla aún sin desplegar) deja la lista vacía.
    const lecturaPendientes = leerPendientes().catch((): LineaPendiente[] => []);
    try {
      const datos = await leerHistoria();
      // «Hoy» se recalcula en cada carga: sin temporizadores.
      const separado = separarPorFecha(datos.conciertos, hoyLocal());
      setConciertos(separado.historia);
      setProximos(separado.proximos);
      const idsProximos = new Set(separado.proximos.map((p) => p.id));
      setProximosCompletos(datos.conciertos.filter((c) => idsProximos.has(c.id)));
      setFestivales(datos.festivales);
      setConciertosTodos(datos.conciertos);
      setError(null);
      // Sin await: las fotos no bloquean `cargando`.
      void cargarFotos(datos.conciertos, () => carga.current === esta, setCacheFotos);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido cargar tu historia.');
    } finally {
      const leidas = await lecturaPendientes;
      if (carga.current === esta) setPendientes(leidas);
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  const valor = useMemo<ValorHistoria>(() => {
    const buscarConcierto = (id: string) => conciertos.find((c) => c.id === id) ?? proximosCompletos.find((c) => c.id === id);
    const fotoDe = (mbid?: string) => (mbid ? cacheFotos.get(mbid)?.foto ?? undefined : undefined);
    const artistaPorMbid = new Map<string, string>();
    for (const c of conciertosTodos) if (c.artistaMbid && !artistaPorMbid.has(c.artistaMbid)) artistaPorMbid.set(c.artistaMbid, c.artista);
    const fotos: { artista: string; mbid: string; foto: FotoLimpia }[] = [];
    for (const [mbid, artista] of artistaPorMbid) {
      const foto = cacheFotos.get(mbid)?.foto;
      if (foto) fotos.push({ artista, mbid, foto });
    }
    fotos.sort((a, b) => a.artista.localeCompare(b.artista, 'es'));
    const sinEmparejar = [...conciertos, ...proximosCompletos].filter((c) => c.emparejado === 'revisar');
    return { conciertos, proximos, festivales, cargando, error, recargar, buscarConcierto, fotoDe, fotos, pendientes, sinEmparejar };
  }, [conciertos, proximos, proximosCompletos, festivales, cargando, error, recargar, cacheFotos, conciertosTodos, pendientes]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useHistoria(): ValorHistoria {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useHistoria debe usarse dentro de <HistoriaProvider>.');
  return valor;
}
