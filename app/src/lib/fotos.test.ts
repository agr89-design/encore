import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aFotoDeFila, aFotosDeFuncion, esIncompleto, mbidsPendientes, trozos, type FotoLimpia } from './fotos.ts';

const A = '9c9f1380-2516-4fc9-a3e6-f9f61941d090';
const B = '5b11f4ce-a62d-471e-81fc-a69a8278c7da';
const AHORA = new Date('2026-12-05T12:00:00Z');
const haceDias = (d: number) => new Date(AHORA.getTime() - d * 86_400_000).toISOString();

const FOTO: FotoLimpia = {
  url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Muse.jpg/500px-Muse.jpg',
  autor: 'Alguien',
  licencia: 'CC BY-SA 4.0',
  licenciaUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  paginaUrl: 'https://commons.wikimedia.org/wiki/File:Muse.jpg',
};

test('mbidsPendientes: sin fila está pendiente', () => {
  assert.deepEqual(mbidsPendientes([A], new Map(), AHORA), [A]);
});

test('mbidsPendientes: una foto caduca a los 90 días', () => {
  const c = (d: number) => new Map([[A, { foto: FOTO, consultadaEn: haceDias(d) }]]);
  assert.deepEqual(mbidsPendientes([A], c(10), AHORA), []);
  assert.deepEqual(mbidsPendientes([A], c(91), AHORA), [A]);
});

test('mbidsPendientes: un «sin foto» caduca a los 30 días', () => {
  const c = (d: number) => new Map([[A, { foto: null, consultadaEn: haceDias(d) }]]);
  assert.deepEqual(mbidsPendientes([A], c(29), AHORA), []);
  assert.deepEqual(mbidsPendientes([A], c(31), AHORA), [A]);
});

test('mbidsPendientes: los repetidos salen una vez', () => {
  assert.deepEqual(mbidsPendientes([A, B, A], new Map(), AHORA), [A, B]);
});

test('mbidsPendientes ignora lo que no es un mbid', () => {
  assert.deepEqual(mbidsPendientes(['nada', A.toUpperCase(), A], new Map(), AHORA), [A]);
});

test('esIncompleto solo con incompleto: true', () => {
  assert.equal(esIncompleto({ fotos: [], incompleto: true }), true);
  assert.equal(esIncompleto({ fotos: [], incompleto: false }), false);
  assert.equal(esIncompleto(null), false);
  assert.equal(esIncompleto({ incompleto: 'true' }), false);
});

test('aFotoDeFila exige que la página sea un File: de Commons', () => {
  const fila = (pagina: string) => ({ artista_mbid: A, url: FOTO.url, autor: 'x', licencia: 'CC0', licencia_url: null, pagina_url: pagina, consultada_en: haceDias(1) });
  assert.ok(aFotoDeFila(fila('https://commons.wikimedia.org/wiki/File:X.jpg')));
  assert.equal(aFotoDeFila(fila('https://commons.wikimedia.org/wiki/Category:X')), null);
  assert.equal(aFotoDeFila(fila('https://commons.wikimedia.org/w/index.php?title=X')), null);
});

test('aFotoDeFila descarta una URL que no es de Wikimedia', () => {
  assert.equal(
    aFotoDeFila({ artista_mbid: A, url: 'https://example.com/x.jpg', autor: 'x', licencia: 'CC0', licencia_url: null, pagina_url: 'https://commons.wikimedia.org/wiki/File:X.jpg', consultada_en: haceDias(1) }),
    null,
  );
});

test('aFotoDeFila lee una foto válida y una fila «sin foto»', () => {
  const f = aFotoDeFila({
    artista_mbid: A,
    url: FOTO.url,
    autor: FOTO.autor,
    licencia: FOTO.licencia,
    licencia_url: FOTO.licenciaUrl,
    pagina_url: FOTO.paginaUrl,
    consultada_en: '2026-12-01T00:00:00Z',
  });
  assert.deepEqual(f, { mbid: A, foto: FOTO, consultadaEn: '2026-12-01T00:00:00Z' });
  const sin = aFotoDeFila({ artista_mbid: A, url: null, autor: null, licencia: null, licencia_url: null, pagina_url: null, consultada_en: '2026-12-01T00:00:00Z' });
  assert.deepEqual(sin, { mbid: A, foto: null, consultadaEn: '2026-12-01T00:00:00Z' });
  assert.equal(aFotoDeFila(null), null);
  assert.equal(aFotoDeFila({ artista_mbid: 3 }), null);
});

test('aFotosDeFuncion con basura devuelve []', () => {
  assert.deepEqual(aFotosDeFuncion(null), []);
  assert.deepEqual(aFotosDeFuncion({}), []);
  assert.deepEqual(aFotosDeFuncion({ fotos: [{ mbid: 3 }] }), []);
  assert.deepEqual(aFotosDeFuncion([{ mbid: 3 }]), []);
});

test('aFotosDeFuncion lee fotos y nulos', () => {
  assert.deepEqual(aFotosDeFuncion({ fotos: [{ mbid: A, foto: FOTO }, { mbid: B, foto: null }], incompleto: false }), [
    { mbid: A, foto: FOTO },
    { mbid: B, foto: null },
  ]);
});

test('trozos parte en grupos de n', () => {
  assert.deepEqual(trozos([1, 2, 3], 2), [[1, 2], [3]]);
  assert.deepEqual(trozos([], 2), []);
});
