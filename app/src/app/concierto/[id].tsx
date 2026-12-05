import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Seccion } from '../../components/bloques.tsx';
import { Cabecera } from '../../components/Cabecera.tsx';
import { CreditoFoto } from '../../components/CreditoFoto.tsx';
import { Entrada } from '../../components/Entrada.tsx';
import { Estrellas } from '../../components/Estrellas.tsx';
import { FotoArtista } from '../../components/FotoArtista.tsx';
import { Icono } from '../../components/Iconos.tsx';
import { NoEncontrado } from '../../components/NoEncontrado.tsx';
import { Atribucion } from '../../components/Atribucion.tsx';
import { Boton, Pantalla, Texto } from '../../components/ui.tsx';
import type { Cancion } from '../../datos/tipos.ts';
import { borrarConcierto } from '../../lib/datos.ts';
import { numeroEnHistoria } from '../../lib/historia.ts';
import { useHistoria } from '../../state/Historia.tsx';
import { COLORES, FUENTES, MEDIDAS } from '../../theme/tokens.ts';

const COLORES_AVATAR = [COLORES.accent, COLORES.paper];

function FilaCancion({ n, cancion }: { n: number; cancion: Cancion }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, borderBottomWidth: 1, borderBottomColor: COLORES.line }}>
      <Text style={{ width: 26, textAlign: 'right', fontFamily: FUENTES.textoFuerte, fontSize: 14, color: COLORES.accent }}>{n}</Text>
      <Text style={{ flex: 1, fontFamily: FUENTES.texto, fontSize: 16, lineHeight: 22, color: COLORES.text }}>{cancion.titulo}</Text>
      {cancion.favorita ? (
        <View accessible accessibilityLabel="Canción favorita">
          <Icono nombre="corazon" tamano={20} color={COLORES.accent} />
        </View>
      ) : null}
    </View>
  );
}

export default function FichaConcierto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { conciertos, festivales, buscarConcierto, fotoDe, cargando, error, recargar } = useHistoria();
  const concierto = buscarConcierto(String(id));
  // El favorito local solo existe una vez pulsado; mientras, manda el dato guardado.
  const [favoritoLocal, setFavoritoLocal] = useState<boolean | null>(null);
  const favorito = favoritoLocal ?? concierto?.favorito ?? false;
  const [confirmando, setConfirmando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const borrandoRef = useRef(false);
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null);

  async function borrar(idConcierto: string) {
    if (borrandoRef.current) return;
    borrandoRef.current = true;
    setBorrando(true);
    setErrorBorrar(null);
    try {
      await borrarConcierto(idConcierto);
    } catch (e) {
      setErrorBorrar(e instanceof Error ? e.message : 'No se ha podido borrar. Inténtalo otra vez.');
      borrandoRef.current = false;
      setBorrando(false);
      return;
    }
    // Ya está borrado: `borrando` y la guardia se quedan activos hasta que la navegación desmonte la ficha.
    try {
      await recargar();
    } catch {
      // Si falla la recarga, Inicio la reintentará; el concierto ya no existe.
    }
    router.replace('/');
  }

  if (borrando && !concierto) {
    return (
      <Pantalla>
        <Cabecera />
        <View style={{ marginTop: 24 }} accessibilityLiveRegion="polite">
          <Texto variante="secundario">Borrando…</Texto>
        </View>
      </Pantalla>
    );
  }

  if (!concierto) {
    if (cargando) {
      return (
        <Pantalla>
          <Cabecera />
          <View style={{ marginTop: 24 }} accessibilityLiveRegion="polite">
            <Texto variante="secundario">Cargando…</Texto>
          </View>
        </Pantalla>
      );
    }
    if (error) {
      return (
        <Pantalla>
          <Cabecera />
          <View style={{ marginTop: 24, gap: 12 }}>
            <View accessibilityLiveRegion="polite">
              <Texto>{error}</Texto>
            </View>
            <Boton texto="Reintentar" tipo="principal" onPress={() => void recargar()} />
          </View>
        </Pantalla>
      );
    }
    return <NoEncontrado que="concierto" />;
  }

  const foto = fotoDe(concierto.artistaMbid);
  const festival = concierto.festivalId ? festivales.find((f) => f.id === concierto.festivalId) : undefined;
  // Un próximo aún no está en la historia: lleva el número que le tocará.
  const numero = numeroEnHistoria(conciertos, concierto.id) || conciertos.length + 1;
  const principales = concierto.setlist.filter((c) => !c.enEncore);
  const encore = concierto.setlist.filter((c) => c.enEncore);
  const total = concierto.setlist.length;

  return (
    <Pantalla>
      <Cabecera />
      <FotoArtista artista={concierto.artista} tamano="ancho" foto={foto} />
      {foto ? <CreditoFoto foto={foto} /> : null}
      <View style={{ marginTop: 8 }}>
        <Entrada artista={concierto.artista} fecha={concierto.fecha} fechaPrecision={concierto.fechaPrecision} sala={concierto.sala} ciudad={concierto.ciudad} numero={numero} />
      </View>

      {festival ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(`/festival/${festival.id}`)}
          style={{ marginTop: 14, minHeight: MEDIDAS.tactil, justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 14, letterSpacing: 1, color: COLORES.text, textTransform: 'uppercase' }}>
            {`Parte de ${festival.nombre} ${festival.edicion} `}
            <Text aria-hidden>→</Text>
          </Text>
        </Pressable>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22 }}>
        <View>
          <Texto variante="etiqueta">Mi valoración</Texto>
          <View style={{ marginTop: 6 }}>
            <Estrellas valor={concierto.valoracion} />
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favorito ? 'Quitar de favoritos' : 'Marcar como favorito'}
          accessibilityState={{ selected: favorito }}
          onPress={() => setFavoritoLocal(!favorito)}
          style={{ width: 56, height: 56, borderRadius: MEDIDAS.radio, alignItems: 'center', justifyContent: 'center', backgroundColor: favorito ? COLORES.accent : 'transparent', borderWidth: favorito ? 0 : 2, borderColor: COLORES.line2 }}
        >
          <Icono nombre="corazon" tamano={26} color={favorito ? COLORES.onAccent : COLORES.muted} />
        </Pressable>
      </View>

      {concierto.nota ? <Text style={{ marginTop: 14, fontFamily: FUENTES.texto, fontSize: 17, lineHeight: 26, color: COLORES.text }}>{concierto.nota}</Text> : null}

      {concierto.acompanantes.length > 0 ? (
        <Seccion titulo="Con quién fui">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {concierto.acompanantes.map((nombre, i) => (
              <View key={`${nombre}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingRight: 14, paddingLeft: 4, borderWidth: 1, borderColor: COLORES.line2, borderRadius: MEDIDAS.radio }}>
                <View aria-hidden style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORES_AVATAR[i % COLORES_AVATAR.length] }}>
                  <Text style={{ fontFamily: FUENTES.titulo, fontSize: 20, lineHeight: 22, color: COLORES.onAccent }}>{Array.from(nombre)[0]?.toUpperCase()}</Text>
                </View>
                <Text style={{ fontFamily: FUENTES.textoMedio, fontSize: 14, color: COLORES.text }}>{nombre}</Text>
              </View>
            ))}
          </View>
        </Seccion>
      ) : null}

      {total === 0 ? (
        <Seccion titulo="Setlist">
          <Texto variante="secundario">Sin setlist</Texto>
          <Atribucion url={concierto.setlistfmUrl ?? null} />
        </Seccion>
      ) : (
        <Seccion titulo="Setlist" derecha={`${total} ${total === 1 ? 'canción' : 'canciones'}`}>
          {principales.map((c, i) => (
            <FilaCancion key={`p-${i}`} n={i + 1} cancion={c} />
          ))}
          {encore.length > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 40 }}>
              <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 12, letterSpacing: 2, color: COLORES.accent }}>ENCORE</Text>
              <View aria-hidden style={{ flex: 1, height: 1, backgroundColor: COLORES.line2 }} />
            </View>
          ) : null}
          {encore.map((c, i) => (
            <FilaCancion key={`e-${i}`} n={principales.length + i + 1} cancion={c} />
          ))}
          <Atribucion url={concierto.setlistfmUrl ?? null} />
        </Seccion>
      )}

      <View style={{ marginTop: 40, gap: 12 }}>
        {confirmando ? (
          <>
            <View accessibilityLiveRegion="polite">
              <Texto>¿Borrar este concierto? No se puede deshacer.</Texto>
            </View>
            {borrando ? (
              <View style={{ height: MEDIDAS.botonAlto, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Borrando">
                <ActivityIndicator color={COLORES.accent} />
              </View>
            ) : (
              <>
                <Boton texto="Sí, borrar" tipo="principal" onPress={() => void borrar(concierto.id)} />
                <Boton
                  texto="Cancelar"
                  tipo="secundario"
                  onPress={() => {
                    setConfirmando(false);
                    setErrorBorrar(null);
                  }}
                />
              </>
            )}
          </>
        ) : (
          <Boton texto="Borrar concierto" tipo="secundario" onPress={() => setConfirmando(true)} />
        )}
        {errorBorrar ? (
          <View accessibilityLiveRegion="polite">
            <Texto variante="secundario" color={COLORES.accent}>
              {errorBorrar}
            </Texto>
          </View>
        ) : null}
      </View>
    </Pantalla>
  );
}
