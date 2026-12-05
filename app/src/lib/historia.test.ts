import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Concierto, Festival } from '../datos/tipos.ts';
import { historiaPorAnio, numeroEnHistoria } from './historia.ts';

function concierto(over: Partial<Concierto>): Concierto {
  return {
    id: 'c',
    artista: 'Artista',
    fecha: '2025-01-01',
    sala: 'Sala',
    ciudad: 'Madrid',
    pais: 'España',
    setlist: [],
    acompanantes: [],
    favorito: false,
    emparejado: 'si',
    ...over,
  };
}

function festival(over: Partial<Festival>): Festival {
  return {
    id: 'f',
    nombre: 'Festival',
    edicion: 2025,
    inicio: '2025-07-09',
    fin: '2025-07-11',
    ciudad: 'Benicàssim',
    acompanantes: [],
    ...over,
  };
}

test('historiaPorAnio: años de reciente a antiguo, filas por fecha descendente', () => {
  const cs = [
    concierto({ id: 'a', fecha: '2024-03-01' }),
    concierto({ id: 'b', fecha: '2025-02-01' }),
    concierto({ id: 'c', fecha: '2025-06-01' }),
  ];
  const h = historiaPorAnio(cs, []);
  assert.deepEqual(h.map((x) => x.anio), [2025, 2024]);
  assert.deepEqual(
    h[0].filas.map((f) => (f.tipo === 'concierto' ? f.concierto.id : '')),
    ['c', 'b'],
  );
});

test('historiaPorAnio: un festival con 2 conciertos es una fila y ninguno sale suelto', () => {
  const f = festival({});
  const cs = [
    concierto({ id: 'a', fecha: '2025-07-09', festivalId: 'f' }),
    concierto({ id: 'b', fecha: '2025-07-10', festivalId: 'f' }),
    concierto({ id: 'c', fecha: '2025-09-01' }),
  ];
  const h = historiaPorAnio(cs, [f]);
  assert.equal(h.length, 1);
  const filas = h[0].filas;
  assert.equal(filas.length, 2);
  assert.equal(filas[0].tipo, 'concierto'); // 1 sep es posterior al inicio del festival
  const fila = filas[1];
  assert.equal(fila.tipo, 'festival');
  if (fila.tipo === 'festival') {
    assert.equal(fila.conciertos.length, 2);
    assert.equal(fila.festival.id, 'f');
  }
  const sueltos = filas.filter((x) => x.tipo === 'concierto');
  assert.equal(sueltos.length, 1);
});

test('historiaPorAnio: festival sin conciertos aparece; concierto con festival desconocido sale suelto', () => {
  const h = historiaPorAnio(
    [concierto({ id: 'x', fecha: '2025-05-01', festivalId: 'nope' })],
    [festival({ id: 'vacio', inicio: '2023-07-01', fin: '2023-07-03' })],
  );
  assert.deepEqual(h.map((x) => x.anio), [2025, 2023]);
  assert.equal(h[0].filas[0].tipo, 'concierto');
  assert.equal(h[1].filas[0].tipo, 'festival');
});

test('numeroEnHistoria: el más antiguo es 1 y el empate se ordena por id', () => {
  const cs = [
    concierto({ id: 'z', fecha: '2025-05-01' }),
    concierto({ id: 'b', fecha: '2024-01-01' }),
    concierto({ id: 'a', fecha: '2025-05-01' }),
  ];
  assert.equal(numeroEnHistoria(cs, 'b'), 1);
  assert.equal(numeroEnHistoria(cs, 'a'), 2);
  assert.equal(numeroEnHistoria(cs, 'z'), 3);
  assert.equal(numeroEnHistoria(cs, 'no-existe'), 0);
});

test('un festival sin inicio va detrás de los conciertos de su año', () => {
  const h = historiaPorAnio(
    [concierto({ id: 'c1', fecha: '2025-01-10' })],
    [festival({ id: 'f1', edicion: 2025, inicio: undefined, fin: undefined })],
  );
  assert.equal(h.length, 1);
  assert.equal(h[0].anio, 2025);
  assert.equal(h[0].filas[0].tipo, 'concierto');
  assert.equal(h[0].filas[1].tipo, 'festival');
});
