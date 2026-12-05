import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Concierto, Festival, Proximo } from '../datos/tipos.ts';
import { separarPorFecha } from '../lib/conciertos.ts';
import { leerHistoria } from '../lib/datos.ts';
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
};

const Contexto = createContext<ValorHistoria | null>(null);

export function HistoriaProvider({ children }: { children: ReactNode }) {
  const [conciertos, setConciertos] = useState<Concierto[]>([]);
  const [proximos, setProximos] = useState<Proximo[]>([]);
  const [proximosCompletos, setProximosCompletos] = useState<Concierto[]>([]);
  const [festivales, setFestivales] = useState<Festival[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    try {
      const datos = await leerHistoria();
      // «Hoy» se recalcula en cada carga: sin temporizadores.
      const separado = separarPorFecha(datos.conciertos, hoyLocal());
      setConciertos(separado.historia);
      setProximos(separado.proximos);
      const idsProximos = new Set(separado.proximos.map((p) => p.id));
      setProximosCompletos(datos.conciertos.filter((c) => idsProximos.has(c.id)));
      setFestivales(datos.festivales);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido cargar tu historia.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  const valor = useMemo<ValorHistoria>(() => {
    const buscarConcierto = (id: string) => conciertos.find((c) => c.id === id) ?? proximosCompletos.find((c) => c.id === id);
    return { conciertos, proximos, festivales, cargando, error, recargar, buscarConcierto };
  }, [conciertos, proximos, proximosCompletos, festivales, cargando, error, recargar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useHistoria(): ValorHistoria {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useHistoria debe usarse dentro de <HistoriaProvider>.');
  return valor;
}
