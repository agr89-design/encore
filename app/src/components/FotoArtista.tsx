import React from 'react';
import { Image, Text, View } from 'react-native';
import { iniciales } from '../lib/texto.ts';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

type Props = { artista: string; tamano: number | 'ancho'; uri?: string };

/** Foto del artista; sin `uri` (siempre, hasta la fase 3) es un hueco con sus iniciales. */
export function FotoArtista({ artista, tamano, uri }: Props) {
  const medidas = tamano === 'ancho' ? { width: '100%' as const, height: 200 } : { width: tamano, height: tamano };
  if (uri) {
    return <Image source={{ uri }} accessibilityLabel={`Foto de ${artista}`} style={[medidas, { borderRadius: MEDIDAS.radio, backgroundColor: COLORES.surface }]} />;
  }
  const letras = iniciales(artista);
  const fuente = tamano === 'ancho' ? 72 : Math.round(tamano * 0.4);
  return (
    <View
      aria-hidden
      style={[medidas, { backgroundColor: COLORES.surface, borderWidth: 1, borderColor: COLORES.line2, borderRadius: MEDIDAS.radio, alignItems: 'center', justifyContent: 'center' }]}
    >
      <Text style={{ fontFamily: FUENTES.titulo, fontSize: fuente, lineHeight: Math.round(fuente * 1.05), color: COLORES.muted }}>{letras}</Text>
    </View>
  );
}
