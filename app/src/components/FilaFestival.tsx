import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Festival } from '../datos/tipos.ts';
import { estrellas, fechaCorta, tamanoTitulo, textoValoracion } from '../lib/fechas.ts';
import { COLORES, FUENTES } from '../theme/tokens.ts';
import { ColumnaFecha } from './bloques.tsx';
import { FotoArtista } from './FotoArtista.tsx';

function ColumnaSinDias() {
  return (
    <View style={{ width: 44, alignItems: 'center' }}>
      <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 11, letterSpacing: 1, color: COLORES.muted, textAlign: 'center' }}>SIN DÍAS</Text>
    </View>
  );
}

type Props = { festival: Festival; vistos: number; onPress?: () => void };

export function FilaFestival({ festival, vistos, onPress }: Props) {
  const titulo = `${festival.nombre} ${festival.edicion}`;
  const tam = tamanoTitulo(titulo, 30);
  const valorado = festival.valoracion !== undefined;
  const etiqueta = `FESTIVAL · ${vistos} ${vistos === 1 ? 'visto' : 'vistos'}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titulo}, festival, ${vistos} ${vistos === 1 ? 'concierto visto' : 'conciertos vistos'}, ${festival.ciudad}. ${textoValoracion(festival.valoracion)}`}
      onPress={onPress}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORES.line }}
    >
      {festival.inicio ? <ColumnaFecha fecha={festival.inicio} /> : <ColumnaSinDias />}
      {/* Hueco del logo del festival; hasta tenerlo, sus iniciales. */}
      <FotoArtista artista={festival.nombre} tamano={48} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ alignSelf: 'flex-start', backgroundColor: COLORES.line2, paddingHorizontal: 6, paddingVertical: 2, marginBottom: 4 }}>
          <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 11, letterSpacing: 1.5, color: COLORES.text }}>{etiqueta}</Text>
        </View>
        <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: tam, lineHeight: Math.round(tam * 1.05), color: COLORES.text, textTransform: 'uppercase' }}>{titulo}</Text>
        <Text style={{ fontFamily: FUENTES.texto, fontSize: 13, lineHeight: 18, color: COLORES.muted }}>{festival.ciudad}</Text>
        {valorado ? <Text style={{ fontFamily: FUENTES.texto, fontSize: 13, lineHeight: 18, color: COLORES.accent }}>{estrellas(festival.valoracion)}</Text> : null}
      </View>
    </Pressable>
  );
}
