import React from 'react';
import { Linking, Pressable, Text } from 'react-native';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

/** Atribución obligatoria de setlist.fm: el texto exacto, enlazado a la página del setlist o a la portada. */
export function Atribucion({ url }: { url: string | null }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => Linking.openURL(url ?? 'https://www.setlist.fm').catch(() => {})}
      style={{ minHeight: MEDIDAS.tactil, justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: FUENTES.texto, fontSize: 12, color: COLORES.muted, textDecorationLine: 'underline' }}>Setlists de setlist.fm</Text>
    </Pressable>
  );
}
