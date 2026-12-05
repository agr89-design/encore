import * as SecureStore from 'expo-secure-store';

// Almacén de la sesión de Supabase en el móvil: Keystore (Android) / Keychain (iOS).
// SecureStore admite ~2 KB por valor, así que la sesión se guarda troceada.

const TROZO = 1800;
const OPCIONES: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const claveSegura = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

async function removeItem(key: string): Promise<void> {
  const k = claveSegura(key);
  const n = Number(await SecureStore.getItemAsync(`${k}.n`, OPCIONES)) || 0;
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`, OPCIONES);
  await SecureStore.deleteItemAsync(`${k}.n`, OPCIONES);
}

export const almacenSeguro = {
  async getItem(key: string): Promise<string | null> {
    const k = claveSegura(key);
    const n = Number(await SecureStore.getItemAsync(`${k}.n`, OPCIONES)) || 0;
    if (!n) return null;
    let valor = '';
    for (let i = 0; i < n; i++) {
      const parte = await SecureStore.getItemAsync(`${k}.${i}`, OPCIONES);
      if (parte == null) return null;
      valor += parte;
    }
    return valor;
  },
  async setItem(key: string, value: string): Promise<void> {
    await removeItem(key);
    const k = claveSegura(key);
    const partes = Math.ceil(value.length / TROZO);
    for (let i = 0; i < partes; i++) {
      await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * TROZO, (i + 1) * TROZO), OPCIONES);
    }
    await SecureStore.setItemAsync(`${k}.n`, String(partes), OPCIONES);
  },
  removeItem,
};
