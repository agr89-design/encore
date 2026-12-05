import test from 'node:test';
import assert from 'node:assert/strict';
import { validarConfiguracion } from './configuracion.ts';

const URL_OK = 'https://abcdefghijklmnopqrst.supabase.co';

test('acepta URL de proyecto y clave publicable', () => {
  assert.deepEqual(validarConfiguracion(URL_OK, 'sb_publishable_abc'), { supabaseUrl: URL_OK, supabaseKey: 'sb_publishable_abc' });
});

test('falta una variable → nombra la variable y app/.env', () => {
  assert.throws(() => validarConfiguracion(undefined, 'sb_publishable_abc'), /EXPO_PUBLIC_SUPABASE_URL.*app\/\.env/);
  assert.throws(() => validarConfiguracion(URL_OK, ''), /EXPO_PUBLIC_SUPABASE_KEY/);
});

test('URL que no es de un proyecto de Supabase', () => {
  assert.throws(() => validarConfiguracion('http://abcdefghijklmnopqrst.supabase.co', 'sb_publishable_abc'), /https:\/\/<proyecto>\.supabase\.co/);
  assert.throws(() => validarConfiguracion('https://evil.example.com', 'sb_publishable_abc'));
});

test('rechaza claves secretas sin mostrarlas', () => {
  for (const clave of ['sb_secret_XYZ123', 'eyJ…service_role…', 'cualquier_otra']) {
    assert.throws(() => validarConfiguracion(URL_OK, clave), (e: Error) => /PUBLICABLE/.test(e.message) && !e.message.includes(clave));
  }
});
