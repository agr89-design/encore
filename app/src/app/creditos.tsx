import React from 'react';
import { Text, View } from 'react-native';
import { Cabecera } from '../components/Cabecera.tsx';
import { CreditoFoto } from '../components/CreditoFoto.tsx';
import { Pantalla, Texto, Titular } from '../components/ui.tsx';
import { useHistoria } from '../state/Historia.tsx';
import { COLORES, FUENTES } from '../theme/tokens.ts';

export default function Creditos() {
  const { fotos } = useHistoria();
  return (
    <Pantalla>
      <Cabecera />
      <Titular>CRÉDITOS DE LAS FOTOS</Titular>
      {fotos.length === 0 ? <Texto variante="secundario">Todavía no hay fotos de artistas.</Texto> : null}
      {fotos.map(({ mbid, artista, foto }) => (
        <View key={mbid} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORES.line }}>
          <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: 26, lineHeight: 28, color: COLORES.text, textTransform: 'uppercase' }}>{artista}</Text>
          <CreditoFoto foto={foto} />
        </View>
      ))}
      <View style={{ marginTop: 20 }}>
        <Texto variante="secundario" tamano={12}>Datos de Wikidata (CC0)</Texto>
      </View>
    </Pantalla>
  );
}
