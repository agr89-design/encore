import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leerAcompanantes } from './acompanantes.ts';

test('separa por / y coma, sin vacíos ni repetidos (sin distinguir mayúsculas)', () => {
  assert.deepEqual(leerAcompanantes('Laura/Pablo, ana ,Ana//'), ['Laura', 'Pablo', 'ana']);
});

test('texto vacío da lista vacía', () => {
  assert.deepEqual(leerAcompanantes(''), []);
});

test('como mucho 30 nombres', () => {
  const texto = Array.from({ length: 40 }, (_, i) => `n${i}`).join(',');
  assert.equal(leerAcompanantes(texto).length, 30);
});

test('recorta cada nombre a 80 caracteres', () => {
  assert.equal(leerAcompanantes('a'.repeat(100))[0].length, 80);
});
