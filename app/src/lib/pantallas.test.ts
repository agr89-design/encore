import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Concierto, Proximo } from '../datos/tipos.ts';
import { aniosConHistoria, anioInicial, primerAnio, proximosOrdenados } from './pantallas.ts';

const base: Concierto = {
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
};

function p(fecha: string): Proximo {
  return { id: fecha, titulo: 'Próximo', fecha, ciudad: 'Madrid', acompanantes: [] };
}

test('aniosConHistoria: únicos, sin futuros, de más reciente a más antiguo', () => {
  const c = (fecha: string) => ({ ...base, id: fecha, fecha });
  assert.deepEqual(aniosConHistoria([c('2024-05-01'), c('2026-01-01'), c('2024-09-09'), c('2027-03-01')], '2026-12-05'), [2026, 2024]);
  assert.deepEqual(aniosConHistoria([], '2026-12-05'), []);
});

test('anioInicial: el más reciente o el de hoy', () => {
  assert.equal(anioInicial([2025, 2019], '2026-12-05'), 2025);
  assert.equal(anioInicial([], '2026-12-05'), 2026);
});

test('proximosOrdenados ordena por fecha sin mutar', () => {
  const lista = [p('2027-03-01'), p('2026-12-20')];
  assert.deepEqual(proximosOrdenados(lista).map((x) => x.fecha), ['2026-12-20', '2027-03-01']);
  assert.equal(lista[0].fecha, '2027-03-01');
});

test('primerAnio', () => {
  assert.equal(primerAnio([{ anio: 2026 }, { anio: 2010 }]), 2010);
  assert.equal(primerAnio([]), undefined);
});
