import test from 'node:test';
import assert from 'node:assert/strict';
import { noches, validarConsulta, limpiarNombre, mensajeConsulta, mensajeSinFechas, resumenEstadia, urlWhatsApp } from '../public/js/consulta.js';

const HOY = '2026-12-17';
const base = { llegada: '2027-01-02', salida: '2027-01-09', adultos: 4, ninos: 1 };

test('cuenta las noches entre llegada y salida', () => {
  assert.equal(noches('2027-01-02', '2027-01-09'), 7);
  assert.equal(noches('2026-12-31', '2027-01-01'), 1);
});

test('una consulta completa no tiene errores', () => {
  assert.equal(validarConsulta(base, HOY), null);
});

test('pide las dos fechas', () => {
  assert.equal(validarConsulta({ ...base, llegada: '' }, HOY), 'Elegí la fecha de llegada.');
  assert.equal(validarConsulta({ ...base, salida: '' }, HOY), 'Elegí la fecha de salida.');
});

test('rechaza una llegada anterior a hoy', () => {
  assert.equal(validarConsulta({ ...base, llegada: '2026-12-16' }, HOY), 'La llegada no puede ser anterior a hoy.');
});

test('rechaza una salida que no es posterior a la llegada', () => {
  assert.equal(validarConsulta({ ...base, salida: '2027-01-02' }, HOY), 'La salida tiene que ser después de la llegada.');
});

test('el mensaje saluda a Laura y dice cuántas noches, de qué día a qué día', () => {
  assert.equal(
    mensajeConsulta(base),
    'Hola Laura, ¿cómo estás?\n\n' +
      'Quiero consultar por el departamento de Mar del Plata.\n\n' +
      '*Son 7 noches*\n' +
      'Desde el *sábado 2 de enero de 2027*\n' +
      'Hasta el *sábado 9 de enero de 2027*\n\n' +
      'Somos *4 adultos y 1 chico menor de 12 años*.\n\n' +
      '¿Está disponible? ¡Muchas gracias!',
  );
});

test('el mensaje usa singular y omite los chicos si no hay', () => {
  const m = mensajeConsulta({ ...base, salida: '2027-01-03', adultos: 1, ninos: 0 });
  assert.match(m, /\*Es 1 noche\*\n/);
  assert.match(m, /Somos \*1 adulto\*\.\n/);
  const dos = mensajeConsulta({ ...base, ninos: 2 });
  assert.match(dos, /Somos \*4 adultos y 2 chicos menores de 12 años\*\.\n/);
});

test('si hay nombre, el mensaje se presenta antes de consultar', () => {
  const m = mensajeConsulta({ ...base, nombre: 'Ana' });
  assert.match(m, /^Hola Laura, ¿cómo estás\?\n\nSoy \*Ana\*\. Quiero consultar por el departamento de Mar del Plata\.\n/);
});

test('sin nombre, o con solo espacios, el mensaje queda como antes', () => {
  const sin = mensajeConsulta(base);
  assert.equal(mensajeConsulta({ ...base, nombre: '' }), sin);
  assert.equal(mensajeConsulta({ ...base, nombre: '   ' }), sin);
  assert.match(sin, /\n\nQuiero consultar por el departamento/);
});

test('el nombre se limpia: sin símbolos de formato de WhatsApp, renglones ni espacios de más', () => {
  assert.equal(limpiarNombre('  *María*  _José_ \n'), 'María José');
  assert.equal(limpiarNombre('~Ana~ `x`'), 'Ana x');
  assert.equal(limpiarNombre('a'.repeat(100)).length, 40);
  assert.equal(limpiarNombre(undefined), '');
  // un nombre con asteriscos no rompe las partes en negrita del mensaje
  const m = mensajeConsulta({ ...base, nombre: '*Ana*' });
  assert.equal(m.split('*').length - 1, 10); // 5 datos remarcados, cada uno con su par de asteriscos
});

test('sin fechas también puede llevar el nombre', () => {
  assert.match(mensajeSinFechas('Ana'), /^Hola Laura, ¿cómo estás\?\n\nSoy \*Ana\*\. Vi la página/);
  assert.match(mensajeSinFechas(), /^Hola Laura, ¿cómo estás\?\n\nVi la página/);
});

test('sin fechas también saluda a Laura', () => {
  assert.match(mensajeSinFechas(), /^Hola Laura, ¿cómo estás\?/);
});

test('resume la estadía en una frase', () => {
  assert.equal(resumenEstadia(base), '7 noches: del sábado 2 de enero al sábado 9 de enero');
});

test('el enlace va al número del dueño con el mensaje codificado', () => {
  const url = new URL(urlWhatsApp('Hola, ¿cómo va? & saludos'));
  assert.equal(url.origin + url.pathname, 'https://wa.me/5492245402684');
  assert.equal(url.searchParams.get('text'), 'Hola, ¿cómo va? & saludos');
});
