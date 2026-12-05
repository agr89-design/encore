import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validarBusqueda } from './busqueda.ts';

const base = { artista: 'Muse', fecha: '', ciudad: '', anio: '' };

test('validarBusqueda necesita artista y al menos fecha, ciudad o año', () => {
  assert.equal(validarBusqueda(base).consulta, null);
  assert.deepEqual(validarBusqueda({ ...base, ciudad: ' Madrid ' }).consulta, { artista: 'Muse', ciudad: 'Madrid' });
  assert.deepEqual(validarBusqueda({ ...base, fecha: '28/04/2023' }).consulta, { artista: 'Muse', fecha: '2023-04-28' });
  assert.deepEqual(validarBusqueda({ ...base, anio: '2023', ciudad: 'Madrid' }).consulta, { artista: 'Muse', ciudad: 'Madrid', anio: 2023 });
  assert.equal(validarBusqueda({ ...base, artista: 'M', ciudad: 'Madrid' }).consulta, null);
});

test('validarBusqueda avisa de fecha, año y ciudad mal escritos', () => {
  assert.ok(validarBusqueda({ ...base, fecha: '4/2023' }).errorFecha);
  assert.ok(validarBusqueda({ ...base, anio: '1949' }).errorAnio);
  assert.ok(validarBusqueda({ ...base, ciudad: 'M' }).errorCiudad);
  assert.equal(validarBusqueda({ ...base, ciudad: 'M' }).consulta, null);
});

test('validarBusqueda no admite fecha y año a la vez', () => {
  const r = validarBusqueda({ ...base, fecha: '28/04/2023', anio: '2023' });
  assert.equal(r.errorJuntos, 'Pon la fecha o el año, no los dos.');
  assert.equal(r.consulta, null);
});

test('validarBusqueda rechaza artista o ciudad de más de 100 caracteres', () => {
  const largo = 'a'.repeat(101);
  const a = validarBusqueda({ ...base, artista: largo, ciudad: 'Madrid' });
  assert.ok(a.errorArtista);
  assert.equal(a.consulta, null);
  const c = validarBusqueda({ ...base, ciudad: largo });
  assert.ok(c.errorCiudad);
  assert.equal(c.consulta, null);
  assert.ok(validarBusqueda({ ...base, artista: 'a'.repeat(100), ciudad: 'b'.repeat(100) }).consulta);
});
