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
};

const Contexto = createContext<ValorHistoria | null>(null);

export function HistoriaProvider({ children }: { children: ReactNode }) {
  const [conciertos, setConciertos] = useState<Concierto[]>([]);
  const [proximos, setProximos] = useState<Proximo[]>([]);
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

  const valor = useMemo<ValorHistoria>(
    () => ({ conciertos, proximos, festivales, cargando, error, recargar }),
    [conciertos, proximos, festivales, cargando, error, recargar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useHistoria(): ValorHistoria {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useHistoria debe usarse dentro de <HistoriaProvider>.');
  return valor;
}
