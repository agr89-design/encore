import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codigoCompleto, limpiarCodigo, MENSAJES, mensajeAlPedir, mensajeAlVerificar, normalizarEmail } from './acceso.ts';

test('normalizarEmail', () => {
  assert.equal(normalizarEmail('  Ale@Correo.ES '), 'ale@correo.es');
  assert.equal(normalizarEmail('sin-arroba'), null);
  assert.equal(normalizarEmail('a b@c.es'), null);
  assert.equal(normalizarEmail(`${'a'.repeat(250)}@c.es`), null);
});
test('limpiarCodigo y codigoCompleto', () => {
  assert.equal(limpiarCodigo('123 456'), '123456');
  assert.equal(limpiarCodigo('12-34-56-78'), '123456');
  assert.equal(codigoCompleto('12345'), false);
  assert.equal(codigoCompleto('123456'), true);
});
test('mensajeAlPedir no revela si el email existe', () => {
  assert.equal(mensajeAlPedir(null), MENSAJES.codigoEnviado);
  assert.equal(mensajeAlPedir({ status: 400 }), MENSAJES.codigoEnviado);
  assert.equal(mensajeAlPedir({ status: 422 }), MENSAJES.codigoEnviado);
  assert.equal(mensajeAlPedir({ status: 429 }), MENSAJES.demasiados);
  assert.equal(mensajeAlPedir({}), MENSAJES.sinConexion);
  assert.equal(mensajeAlPedir({ status: 0 }), MENSAJES.sinConexion);
});
test('mensajeAlVerificar', () => {
  assert.equal(mensajeAlVerificar({ status: 400 }), MENSAJES.codigoMalo);
  assert.equal(mensajeAlVerificar({ status: 429 }), MENSAJES.demasiados);
  assert.equal(mensajeAlVerificar({}), MENSAJES.sinConexion);
  assert.equal(mensajeAlVerificar({ status: 0 }), MENSAJES.sinConexion);
});
