import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Seccion } from '../components/bloques.tsx';
import { Cabecera } from '../components/Cabecera.tsx';
import { FilaConcierto } from '../components/FilaConcierto.tsx';
import { Boton, Pantalla, Texto, Titular } from '../components/ui.tsx';
import { dejarSinEmparejar, marcarPendiente, type LineaPendiente } from '../lib/datos.ts';
import { textoMotivo } from '../lib/pendientes.ts';
import { useHistoria } from '../state/Historia.tsx';
import { COLORES } from '../theme/tokens.ts';

export default function Pendientes() {
  const router = useRouter();
  const { pendientes, sinEmparejar, cargando, recargar } = useHistoria();
  // Una acción a la vez: evita dobles pulsaciones mientras se guarda y se recarga.
  const [ocupado, setOcupado] = useState(false);
  const ocupadoRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  async function hacer(accion: () => Promise<void>) {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    setOcupado(true);
    setError(null);
    try {
      await accion();
      await recargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido actualizar. Inténtalo otra vez.');
    } finally {
      ocupadoRef.current = false;
      setOcupado(false);
    }
  }

  function anadir(l: LineaPendiente) {
    const params: Record<string, string> = { pendiente: l.id };
    if (l.artista) params.artista = l.artista;
    if (l.fecha && l.precision) {
      params.fecha = l.fecha;
      params.precision = l.precision;
    }
    router.push({ pathname: '/anadir', params });
  }

  const vacio = pendientes.length === 0 && sinEmparejar.length === 0;

  return (
    <Pantalla>
      <Cabecera />
      <Titular>Por revisar</Titular>

      {error ? (
        <View accessibilityLiveRegion="polite">
          <Texto variante="secundario" color={COLORES.accent}>
            {error}
          </Texto>
        </View>
      ) : null}

      {vacio ? <Texto variante="secundario">{cargando ? 'Cargando…' : 'No queda nada por revisar.'}</Texto> : null}

      {pendientes.length > 0 ? (
        <Seccion titulo="Líneas que no entendí" derecha={String(pendientes.length)}>
          {pendientes.map((l) => (
            <View key={l.id} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORES.line, gap: 6 }}>
              <Texto>{l.texto}</Texto>
              <Texto variante="etiqueta">{textoMotivo(l.motivo)}</Texto>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 6 }}>
                <View style={{ flex: 1 }}>
                  <Boton texto="Añadir" etiqueta={`Añadir: ${l.texto}`} tipo="principal" desactivado={ocupado} onPress={() => anadir(l)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Boton texto="Descartar" etiqueta={`Descartar: ${l.texto}`} tipo="secundario" desactivado={ocupado} onPress={() => void hacer(() => marcarPendiente(l.id, 'descartada'))} />
                </View>
              </View>
            </View>
          ))}
        </Seccion>
      ) : null}

      {sinEmparejar.length > 0 ? (
        <Seccion titulo="Sin emparejar con setlist.fm" derecha={String(sinEmparejar.length)}>
          {sinEmparejar.map((c) => (
            <View key={c.id} style={{ paddingBottom: 14 }}>
              <FilaConcierto concierto={c} onPress={() => router.push(`/concierto/${c.id}`)} />
              <View style={{ marginTop: 10 }}>
                <Boton texto="Dejar así" etiqueta={`Dejar así: ${c.artista}`} tipo="secundario" desactivado={ocupado} onPress={() => void hacer(() => dejarSinEmparejar(c.id))} />
              </View>
            </View>
          ))}
        </Seccion>
      ) : null}
    </Pantalla>
  );
}
