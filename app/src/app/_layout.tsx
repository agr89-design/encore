import { Archivo_400Regular, Archivo_500Medium, Archivo_700Bold } from '@expo-google-fonts/archivo';
import { BigShouldersDisplay_800ExtraBold, BigShouldersDisplay_900Black } from '@expo-google-fonts/big-shoulders-display';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORES } from '../theme/tokens.ts';

export default function RootLayout() {
  const [cargadas] = useFonts({
    BigShouldersDisplay_800ExtraBold,
    BigShouldersDisplay_900Black,
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_700Bold,
  });
  if (!cargadas) return <View style={{ flex: 1, backgroundColor: COLORES.bg }} />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORES.bg } }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="estadisticas/index" options={{ animation: 'none' }} />
        <Stack.Screen name="estadisticas/anio" options={{ animation: 'none' }} />
        <Stack.Screen name="perfil" options={{ animation: 'none' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
