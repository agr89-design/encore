import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Cabecera } from './Cabecera.tsx';
import { Boton, Pantalla, Texto, Titular } from './ui.tsx';

/** Pantalla para un id que no existe. */
export function NoEncontrado({ que }: { que: 'concierto' | 'festival' }) {
  const router = useRouter();
  return (
    <Pantalla>
      <Cabecera />
      <Titular>No encontrado</Titular>
      <Texto variante="secundario">{que === 'concierto' ? 'Este concierto no existe o se ha borrado.' : 'Este festival no existe o se ha borrado.'}</Texto>
      <View style={{ marginTop: 24 }}>
        <Boton texto="Volver" tipo="secundario" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    </Pantalla>
  );
}
