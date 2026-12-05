import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Concierto } from '../datos/tipos.ts';
import { estrellas, tamanoTitulo, textoFecha, textoValoracion } from '../lib/fechas.ts';
import { useHistoria } from '../state/Historia.tsx';
import { COLORES, FUENTES } from '../theme/tokens.ts';
import { ColumnaFecha } from './bloques.tsx';
import { FotoArtista } from './FotoArtista.tsx';
import { Icono } from './Iconos.tsx';

type Props = { concierto: Concierto; onPress?: () => void };

export function FilaConcierto({ concierto, onPress }: Props) {
  const { fotoDe } = useHistoria();
  const tam = tamanoTitulo(concierto.artista, 30);
  const valorado = concierto.valoracion !== undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${concierto.artista}, ${textoFecha(concierto.fecha, concierto.fechaPrecision)}, ${concierto.sala}, ${concierto.ciudad}. ${textoValoracion(concierto.valoracion)}${concierto.favorito ? ', favorito' : ''}`}
      onPress={onPress}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORES.line }}
    >
      <ColumnaFecha fecha={concierto.fecha} precision={concierto.fechaPrecision} />
      <FotoArtista artista={concierto.artista} tamano={48} foto={fotoDe(concierto.artistaMbid)} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: tam, lineHeight: Math.round(tam * 1.05), color: COLORES.text, textTransform: 'uppercase' }}>{concierto.artista}</Text>
        <Text style={{ fontFamily: FUENTES.texto, fontSize: 13, lineHeight: 18, color: COLORES.muted }}>{concierto.sala}</Text>
        {valorado ? <Text style={{ fontFamily: FUENTES.texto, fontSize: 13, lineHeight: 18, color: COLORES.accent }}>{estrellas(concierto.valoracion)}</Text> : null}
      </View>
      {concierto.favorito ? <Icono nombre="corazon" tamano={22} color={COLORES.accent} /> : null}
    </Pressable>
  );
}
