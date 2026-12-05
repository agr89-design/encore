import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';
import { Icono, type NombreIcono } from './Iconos.tsx';

type Props = { titulo?: string; accion?: { icono: NombreIcono; etiqueta: string; onPress: () => void } };

/** Cabecera de las pantallas de detalle: flecha de volver (44 px) y, opcional, título y una acción. */
export function Cabecera({ titulo, accion }: Props) {
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: -12, marginRight: -12, marginBottom: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Volver"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={{ width: MEDIDAS.tactil, height: MEDIDAS.tactil, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icono nombre="atras" />
      </Pressable>
      {titulo ? (
        <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontFamily: FUENTES.textoFuerte, fontSize: 12, letterSpacing: 2, color: COLORES.muted, textTransform: 'uppercase', textAlign: 'center' }}>
          {titulo}
        </Text>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {accion ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accion.etiqueta}
          onPress={accion.onPress}
          style={{ width: MEDIDAS.tactil, height: MEDIDAS.tactil, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icono nombre={accion.icono} />
        </Pressable>
      ) : (
        <View style={{ width: MEDIDAS.tactil }} />
      )}
    </View>
  );
}
