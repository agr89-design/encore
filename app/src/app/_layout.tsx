import { Archivo_400Regular, Archivo_500Medium, Archivo_700Bold } from '@expo-google-fonts/archivo';
import { BigShouldersDisplay_800ExtraBold, BigShouldersDisplay_900Black } from '@expo-google-fonts/big-shoulders-display';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HistoriaProvider } from '../state/Historia.tsx';
import { SesionProvider, useSesion } from '../state/Sesion.tsx';
import { COLORES } from '../theme/tokens.ts';

export default function RootLayout() {
  const [cargadas] = useFonts({
    BigShouldersDisplay_800ExtraBold,
    BigShouldersDisplay_900Black,
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_700Bold,
  });
  if (!cargadas) return <Carga />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SesionProvider>
        <Rutas />
      </SesionProvider>
    </SafeAreaProvider>
  );
}

function Carga() {
  return <View style={{ flex: 1, backgroundColor: COLORES.bg }} />;
}

/** Sin sesión solo existe «acceso»; con sesión, todo lo demás (incluidas las rutas dinámicas). */
function Rutas() {
  const { sesion, lista } = useSesion();
  if (!lista) return <Carga />;
  // La historia solo se consulta con sesión (RLS ya la limitaría, pero así ni se intenta).
  return sesion ? (
    <HistoriaProvider>
      <Pila sesion />
    </HistoriaProvider>
  ) : (
    <Pila sesion={false} />
  );
}

function Pila({ sesion }: { sesion: boolean }) {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORES.bg } }}>
      <Stack.Protected guard={sesion}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="estadisticas/index" options={{ animation: 'none' }} />
        <Stack.Screen name="estadisticas/anio" options={{ animation: 'none' }} />
        <Stack.Screen name="perfil" options={{ animation: 'none' }} />
        <Stack.Screen name="concierto/[id]" />
        <Stack.Screen name="festival/[id]" />
        <Stack.Screen name="importar" />
        <Stack.Screen name="anadir" />
        <Stack.Screen name="pendientes" />
        <Stack.Screen name="creditos" />
      </Stack.Protected>
      <Stack.Protected guard={!sesion}>
        <Stack.Screen name="acceso" />
      </Stack.Protected>
    </Stack>
  );
}
