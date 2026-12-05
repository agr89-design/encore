import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import type { FotoLimpia } from '../lib/fotos.ts';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

const estilo = { fontFamily: FUENTES.texto, fontSize: 12, lineHeight: 17, color: COLORES.muted } as const;

function abrir(url: string, permitido: (u: string) => boolean) {
  if (permitido(url)) Linking.openURL(url).catch(() => {});
}

const esHttps = (u: string) => u.startsWith('https://');
const esLicencia = (u: string) => u.startsWith('https://') || u.startsWith('http://creativecommons.org/');

/** Crédito de una foto de Wikimedia Commons: autor y licencia, con enlace a la página del archivo y a la licencia. */
export function CreditoFoto({ foto }: { foto: FotoLimpia }) {
  const texto = `Foto: ${foto.autor ?? 'autor desconocido'} · ${foto.licencia} · Wikimedia Commons`;
  return (
    <View>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${texto}. Ver la foto en Wikimedia Commons`}
        onPress={() => abrir(foto.paginaUrl, esHttps)}
        style={{ minHeight: MEDIDAS.tactil, justifyContent: 'center' }}
      >
        <Text style={[estilo, { textDecorationLine: 'underline' }]}>{texto}</Text>
      </Pressable>
      {foto.licenciaUrl ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Licencia ${foto.licencia}`}
          onPress={() => abrir(foto.licenciaUrl as string, esLicencia)}
          style={{ minHeight: MEDIDAS.tactil, justifyContent: 'center' }}
        >
          <Text style={[estilo, { textDecorationLine: 'underline' }]}>{`Licencia ${foto.licencia}`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
