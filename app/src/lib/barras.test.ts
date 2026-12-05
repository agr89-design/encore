import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alturasBarras, textoBarras } from './barras.ts';

const datos = [
  { etiqueta: '2019', total: 2 },
  { etiqueta: '2020', total: 0 },
  { etiqueta: '2021', total: 4, destacado: true },
  { etiqueta: '2022', total: 1 },
];

test('alturasBarras: proporcional, 0 se queda en 0 y el mínimo es 3', () => {
  assert.deepEqual(alturasBarras(datos, 100), [50, 0, 100, 25]);
  assert.deepEqual(alturasBarras([{ etiqueta: 'a', total: 1 }, { etiqueta: 'b', total: 100 }], 100), [3, 100]);
});

test('alturasBarras: todo a cero no divide entre cero', () => {
  assert.deepEqual(alturasBarras([{ etiqueta: 'a', total: 0 }], 80), [0]);
  assert.deepEqual(alturasBarras([], 80), []);
});

test('textoBarras: singular y plural', () => {
  assert.equal(textoBarras(datos), '2019: 2 conciertos, 2020: 0 conciertos, 2021: 4 conciertos, 2022: 1 concierto');
  assert.equal(textoBarras([{ etiqueta: 'Madrid', total: 1 }], ['vez', 'veces']), 'Madrid: 1 vez');
});

test('textoBarras: usa la lectura completa si existe', () => {
  assert.equal(textoBarras([{ etiqueta: 'E', lectura: 'Enero', total: 2 }]), 'Enero: 2 conciertos');
});
