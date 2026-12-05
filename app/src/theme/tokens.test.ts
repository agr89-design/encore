import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLORES, FUENTES, MEDIDAS } from './tokens.ts';

test('colores del cartel de gira', () => {
  assert.deepEqual(COLORES, {
    bg: '#0D0D0D',
    surface: '#161514',
    line: '#2B2927',
    line2: '#3A3734',
    text: '#F5F1E8',
    muted: '#A39E95',
    accent: '#FF5A3C',
    onAccent: '#0D0D0D',
    paper: '#F5F1E8',
    onPaper: '#0D0D0D',
    onPaperMuted: '#5E5A55',
    paperRed: '#C2381F',
  });
});

test('el naranja lleva texto negro encima', () => {
  assert.equal(COLORES.accent, '#FF5A3C');
  assert.equal(COLORES.onAccent, '#0D0D0D');
});

test('medidas: márgenes de 24 y zonas táctiles de al menos 44', () => {
  assert.equal(MEDIDAS.margen, 24);
  assert.ok(MEDIDAS.tactil >= 44);
  assert.equal(MEDIDAS.fab, 60);
  assert.equal(MEDIDAS.barra, 56);
});

test('fuentes de títulos y de texto', () => {
  assert.equal(FUENTES.titulo, 'BigShouldersDisplay_900Black');
  assert.equal(FUENTES.texto, 'Archivo_400Regular');
});
