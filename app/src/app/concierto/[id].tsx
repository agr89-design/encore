import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Cabecera } from '../../components/Cabecera.tsx';
import { Entrada } from '../../components/Entrada.tsx';
import { Estrellas } from '../../components/Estrellas.tsx';
import { FotoArtista } from '../../components/FotoArtista.tsx';
import { Icono } from '../../components/Iconos.tsx';
import { NoEncontrado } from '../../components/NoEncontrado.tsx';
import { Pantalla, Texto } from '../../components/ui.tsx';
import { buscarConcierto, buscarFestival, CONCIERTOS } from '../../datos/ejemplo.ts';
import type { Cancion } from '../../datos/tipos.ts';
import { numeroEnHistoria } from '../../lib/historia.ts';
import { COLORES, FUENTES, MEDIDAS } from '../../theme/tokens.ts';

const COLORES_AVATAR = [COLORES.accent, COLORES.paper];

function Seccion({ titulo, derecha, children }: { titulo: string; derecha?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 26, paddingTop: 14, borderTopWidth: 2, borderTopColor: COLORES.text }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FUENTES.tituloMedio, fontSize: 28, lineHeight: 30, color: COLORES.text, textTransform: 'uppercase' }}>{titulo}</Text>
        {derecha ? <Texto variante="etiqueta">{derecha}</Texto> : null}
      </View>
      {children}
    </View>
  );
}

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
  const concierto = buscarConcierto(String(id));
  const [favorito, setFavorito] = useState(concierto?.favorito ?? false);

  if (!concierto) return <NoEncontrado que="concierto" />;

  const festival = concierto.festivalId ? buscarFestival(concierto.festivalId) : undefined;
  const numero = numeroEnHistoria(CONCIERTOS, concierto.id);
  const principales = concierto.setlist.filter((c) => !c.enEncore);
  const encore = concierto.setlist.filter((c) => c.enEncore);
  const total = concierto.setlist.length;

  return (
    <Pantalla>
      <Cabecera />
      <FotoArtista artista={concierto.artista} tamano="ancho" />
      <View style={{ marginTop: 8 }}>
        <Entrada artista={concierto.artista} fecha={concierto.fecha} sala={concierto.sala} ciudad={concierto.ciudad} numero={numero} />
      </View>

      {festival ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(`/festival/${festival.id}` as never)}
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
          onPress={() => setFavorito((f) => !f)}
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

      {total > 0 ? (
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
          <Text style={{ marginTop: 8, fontFamily: FUENTES.texto, fontSize: 12, color: COLORES.muted }}>Setlists de setlist.fm</Text>
        </Seccion>
      ) : null}
    </Pantalla>
  );
}
