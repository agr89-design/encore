import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leerFechaAproximada } from './fechas.ts';
import type { SetlistEncontrado } from './conciertos.ts';
import { fechaIsoValida, leerParamsAnadir, resolverBusqueda, TEXTO_SIN_SETLIST, textoFormulario, textoMotivo } from './pendientes.ts';

const ID = '3f1c2b4a-1d2e-4f50-9a6b-7c8d9e0f1a2b';

test('textoMotivo: cada motivo en claro', () => {
  assert.equal(textoMotivo('sin_artista'), 'Falta el artista');
  assert.equal(textoMotivo('sin_fecha'), 'Falta la fecha');
  assert.equal(textoMotivo('fecha_aproximada'), 'Solo mes o año');
  assert.equal(textoMotivo('dudosa'), 'Dudosa');
});

test('fechaIsoValida: formato y fecha real', () => {
  assert.equal(fechaIsoValida('2019-07-12'), true);
  assert.equal(fechaIsoValida('2024-02-29'), true);
  assert.equal(fechaIsoValida('2023-02-29'), false);
  assert.equal(fechaIsoValida('2019-13-01'), false);
  assert.equal(fechaIsoValida('2019-7-12'), false);
  assert.equal(fechaIsoValida('1900-01-01'), false);
  assert.equal(fechaIsoValida('2019-07-12T00:00'), false);
});

test('leerParamsAnadir: todo válido', () => {
  assert.deepEqual(leerParamsAnadir({ artista: ' Jungle ', fecha: '2019-07-01', precision: 'mes', pendiente: ID }), {
    artista: 'Jungle',
    fecha: { fecha: '2019-07-01', precision: 'mes' },
    pendiente: ID,
  });
});

test('leerParamsAnadir: lo inválido se ignora', () => {
  assert.deepEqual(leerParamsAnadir({}), {});
  assert.deepEqual(leerParamsAnadir({ artista: 'x'.repeat(201) }), {});
  assert.deepEqual(leerParamsAnadir({ artista: '   ' }), {});
  assert.deepEqual(leerParamsAnadir({ artista: ['a', 'b'] }), {});
  assert.deepEqual(leerParamsAnadir({ fecha: '2019-02-30', precision: 'dia' }), {});
  assert.deepEqual(leerParamsAnadir({ fecha: '2019-02-01', precision: 'semana' }), {});
  assert.deepEqual(leerParamsAnadir({ fecha: '2019-02-01' }), {});
  assert.deepEqual(leerParamsAnadir({ pendiente: 'no-es-un-uuid' }), {});
  assert.deepEqual(leerParamsAnadir({ pendiente: `${ID}x` }), {});
});

test('leerParamsAnadir: artista de 200 se acepta', () => {
  assert.equal(leerParamsAnadir({ artista: 'a'.repeat(200) }).artista?.length, 200);
});

test('textoFormulario: según la precisión y legible por el formulario', () => {
  assert.equal(textoFormulario('2019-07-12', 'dia'), '12/07/2019');
  assert.equal(textoFormulario('2019-07-01', 'mes'), '07/2019');
  assert.equal(textoFormulario('2019-01-01', 'anio'), '2019');
  for (const [f, p] of [['2019-07-12', 'dia'], ['2019-07-01', 'mes'], ['2019-01-01', 'anio']] as const) {
    assert.deepEqual(leerFechaAproximada(textoFormulario(f, p)), { fecha: f, precision: p });
  }
});

const setlistDe = (nombre: string, id = '5b6c7d8e'): SetlistEncontrado => ({
  id,
  url: null,
  fecha: '2024-02-24',
  artista: { nombre, mbid: null },
  sala: null,
  ciudad: null,
  pais: null,
  gira: null,
  canciones: [],
});

test('resolverBusqueda: uno del mismo artista se elige; ninguno o varios dan el aviso', () => {
  const uno = setlistDe('The 1975');
  assert.deepEqual(resolverBusqueda('the 1975', [uno]), { setlist: uno });
  assert.deepEqual(resolverBusqueda('The 1975', []), { aviso: TEXTO_SIN_SETLIST });
  assert.deepEqual(resolverBusqueda('The 1975', [uno, setlistDe('The 1975', '1234abcd')]), { aviso: TEXTO_SIN_SETLIST });
  assert.deepEqual(resolverBusqueda('The 1975', [setlistDe('Otro')]), { aviso: TEXTO_SIN_SETLIST });
});
