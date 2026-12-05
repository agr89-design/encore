import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase.ts';

type ValorSesion = {
  sesion: Session | null;
  /** true tras leer la sesión guardada al arrancar. */
  lista: boolean;
  email: string | null;
  cerrarSesion: () => Promise<void>;
};

const Contexto = createContext<ValorSesion | null>(null);

export function SesionProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [lista, setLista] = useState(false);

  // La sesión guardada al arrancar y los cambios posteriores (entrar, salir, refresco).
  useEffect(() => {
    let activo = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (activo) setSesion(data.session);
      })
      .catch(() => {
        // Fallo al leer el almacén (p. ej. Keystore): se trata como sin sesión.
        if (activo) setSesion(null);
      })
      .finally(() => {
        if (activo) setLista(true);
      });
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => {
      setSesion(nueva);
      setLista(true);
    });
    return () => {
      activo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const valor = useMemo<ValorSesion>(
    () => ({
      sesion,
      lista,
      email: sesion?.user.email ?? null,
      cerrarSesion: async () => {
        // Sin conexión o con error del servidor, signOut global no borra la sesión local:
        // en ese caso se cierra solo en este dispositivo.
        const { error } = await supabase.auth.signOut();
        if (error) await supabase.auth.signOut({ scope: 'local' });
      },
    }),
    [sesion, lista],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ValorSesion {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useSesion debe usarse dentro de <SesionProvider>.');
  return valor;
}
