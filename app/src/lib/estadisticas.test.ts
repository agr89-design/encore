import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Concierto, Festival } from '../datos/tipos.ts';
import { conciertosPorAnio, festivalFavorito, racha, ranking, resumenAnio } from './estadisticas.ts';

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

const enAnios = (...anios: number[]) =>
  anios.map((a, i) => concierto({ id: `c${i}`, fecha: `${a}-06-01` }));

test('conciertosPorAnio incluye años a 0', () => {
  const c = enAnios(2019, 2021, 2022, 2023);
  assert.deepEqual(
    conciertosPorAnio(c, 2019, 2023),
    [
      { anio: 2019, total: 1 },
      { anio: 2020, total: 0 },
      { anio: 2021, total: 1 },
      { anio: 2022, total: 1 },
      { anio: 2023, total: 1 },
    ],
  );
});

test('racha: secuencia más larga de años consecutivos', () => {
  assert.deepEqual(racha(enAnios(2019, 2021, 2022, 2023)), { desde: 2021, hasta: 2023, anios: 3 });
  assert.equal(racha([]), null);
  assert.deepEqual(racha(enAnios(2020, 2020, 2020)), { desde: 2020, hasta: 2020, anios: 1 });
});

test('racha: en empate gana la más reciente', () => {
  assert.deepEqual(racha(enAnios(2015, 2016, 2020, 2021)), { desde: 2020, hasta: 2021, anios: 2 });
});

test('ranking: orden por total desc y luego nombre asc, con límite', () => {
  const items = [
    concierto({ artista: 'Zeta' }),
    concierto({ artista: 'Beta' }),
    concierto({ artista: 'Zeta' }),
    concierto({ artista: 'Alfa' }),
  ];
  assert.deepEqual(ranking(items, (c) => c.artista, 10), [
    { nombre: 'Zeta', total: 2 },
    { nombre: 'Alfa', total: 1 },
    { nombre: 'Beta', total: 1 },
  ]);
  assert.equal(ranking(items, (c) => c.artista, 2).length, 2);
});

test('ranking con string[]: cada elemento cuenta una vez por item; vacíos ignorados', () => {
  const items = [
    concierto({ acompanantes: ['Laura', 'Dani'] }),
    concierto({ acompanantes: ['Laura', 'Laura', ''] }),
    concierto({ acompanantes: ['Dani'] }),
    concierto({ acompanantes: [] }),
  ];
  assert.deepEqual(ranking(items, (c) => c.acompanantes, 5), [
    { nombre: 'Dani', total: 2 },
    { nombre: 'Laura', total: 2 },
  ]);
});

test('resumenAnio', () => {
  const cs = [
    concierto({ id: 'a', artista: 'Vieja', fecha: '2023-05-01', ciudad: 'Madrid' }),
    concierto({ id: 'b', artista: 'Vieja', fecha: '2024-02-10', ciudad: 'Madrid', valoracion: 3, acompanantes: ['Laura'] }),
    concierto({ id: 'c', artista: 'Nueva', fecha: '2024-02-20', ciudad: 'Bilbao', valoracion: 5, acompanantes: ['Laura', 'Dani'] }),
    concierto({ id: 'd', artista: 'Otra', fecha: '2024-07-10', ciudad: 'Bilbao', valoracion: 5, festivalId: 'f1' }),
    concierto({ id: 'e', artista: 'Sin', fecha: '2024-12-31', ciudad: 'Cádiz' }),
    concierto({ id: 'f', artista: 'Futuro', fecha: '2025-01-01' }),
  ];
  const fs: Festival[] = [
    { id: 'f1', nombre: 'F1', edicion: 2024, inicio: '2024-07-09', fin: '2024-07-11', ciudad: 'X', acompanantes: [] },
    { id: 'f2', nombre: 'F2', edicion: 2024, inicio: '2024-08-01', fin: '2024-08-03', ciudad: 'Y', acompanantes: [] },
    { id: 'f3', nombre: 'F3', edicion: 2023, inicio: '2023-08-01', fin: '2023-08-03', ciudad: 'Z', acompanantes: [] },
  ];
  const r = resumenAnio(cs, fs, 2024);
  assert.equal(r.total, 4);
  assert.equal(r.festivales, 2); // f1 por concierto, f2 por inicio
  assert.equal(r.ciudades, 3);
  assert.equal(r.porMes.length, 12);
  assert.deepEqual(r.porMes, [0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  assert.equal(r.primero?.id, 'b');
  assert.equal(r.ultimo?.id, 'e');
  assert.equal(r.mejor?.id, 'd'); // empate a 5: la más reciente
  assert.deepEqual(r.conQuien, [
    { nombre: 'Laura', total: 2 },
    { nombre: 'Dani', total: 1 },
  ]);
  assert.deepEqual(r.primerasVeces.sort(), ['Nueva', 'Otra', 'Sin']);
});

test('resumenAnio: año vacío', () => {
  const r = resumenAnio([], [], 2024);
  assert.equal(r.total, 0);
  assert.equal(r.porMes.length, 12);
  assert.equal(r.primero, undefined);
  assert.equal(r.ultimo, undefined);
  assert.equal(r.mejor, undefined);
  assert.deepEqual(r.conQuien, []);
  assert.deepEqual(r.primerasVeces, []);
});

test('resumenAnio: sin valoraciones no hay mejor', () => {
  const r = resumenAnio([concierto({ fecha: '2024-03-03' })], [], 2024);
  assert.equal(r.mejor, undefined);
});

test('festivalFavorito: más ediciones; empate, la más reciente', () => {
  const f = (nombre: string, edicion: number): Festival => ({ id: `${nombre}${edicion}`, nombre, edicion, inicio: `${edicion}-07-01`, fin: `${edicion}-07-02`, ciudad: 'X', acompanantes: [] });
  assert.deepEqual(festivalFavorito([f('A', 2020), f('B', 2021), f('B', 2022)]), { nombre: 'B', ediciones: 2 });
  assert.deepEqual(festivalFavorito([f('A', 2025), f('B', 2021)]), { nombre: 'A', ediciones: 1 });
  assert.equal(festivalFavorito([]), null);
});

test('ranking desempata con orden español (ñ va tras n)', () => {
  const r = ranking(['Ñaco', 'Nz'], (x) => x, 5);
  assert.deepEqual(r.map((e) => e.nombre), ['Nz', 'Ñaco']);
});

test('porMes no cuenta los conciertos de precisión año', () => {
  const c = [
    concierto({ id: 'a', fecha: '2024-03-10' }),
    concierto({ id: 'b', fecha: '2024-03-01', fechaPrecision: 'mes' }),
    concierto({ id: 'c', fecha: '2024-01-01', fechaPrecision: 'anio' }),
  ];
  const r = resumenAnio(c, [], 2024);
  assert.equal(r.total, 3);
  assert.deepEqual(r.porMes, [0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});
