import assert from 'node:assert/strict';
import { test } from 'node:test';
import { iniciales } from './texto.ts';

test('iniciales: dos palabras', () => {
  assert.equal(iniciales('Fontaines D.C.'), 'FD');
});
test('iniciales: una palabra', () => {
  assert.equal(iniciales('Jungle'), 'J');
});
test('iniciales: vacío o espacios', () => {
  assert.equal(iniciales('  '), '');
  assert.equal(iniciales(''), '');
});
test('iniciales: solo las dos primeras palabras, en mayúsculas', () => {
  assert.equal(iniciales('the black keys band'), 'TB');
});
test('iniciales: espacios repetidos', () => {
  assert.equal(iniciales('  limp   bizkit '), 'LB');
});
