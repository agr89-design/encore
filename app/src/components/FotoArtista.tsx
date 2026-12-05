import React, { useState } from 'react';
import { Image, Text, View } from 'react-native';
import type { FotoLimpia } from '../lib/fotos.ts';
import { iniciales } from '../lib/texto.ts';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

type Props = { artista: string; tamano: number | 'ancho'; foto?: FotoLimpia };

/** Foto del artista; sin `foto` (o si no carga) es un hueco con sus iniciales. */
export function FotoArtista({ artista, tamano, foto }: Props) {
  // Se recuerda la url que falló: una foto nueva merece otro intento.
  const [urlFallida, setUrlFallida] = useState<string>();
  const fallo = foto !== undefined && urlFallida === foto.url;
  const medidas = tamano === 'ancho' ? { width: '100%' as const, height: 200 } : { width: tamano, height: tamano };
  if (foto && !fallo) {
    return (
      <Image
        source={{ uri: foto.url }}
        resizeMode="cover"
        accessibilityLabel={`Foto de ${artista}`}
        onError={() => setUrlFallida(foto.url)}
        style={[medidas, { borderRadius: MEDIDAS.radio, backgroundColor: COLORES.surface }]}
      />
    );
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
