import test from 'node:test';
import assert from 'node:assert/strict';
import { crearApi } from '../netlify/lib/api.mjs';
import { memoryStore } from '../netlify/lib/store.mjs';

const ORIGIN = 'https://depto.test';
const CLAVE = 'una-clave-larga-de-prueba';
const ENV = { ADMIN_PASSWORD: CLAVE, SESSION_SECRET: 's'.repeat(40) };
const NAVEGADOR = 'Mozilla/5.0 (Linux; Android 14) Mobile Safari';

function armar({ env = ENV, ahora = '2026-12-17T15:00:00Z' } = {}) {
  const reloj = { t: new Date(ahora).getTime() };
  const store = memoryStore();
  const api = crearApi({ store, env, now: () => reloj.t });
  const pedir = (ruta, { method = 'GET', body, cookie, origin = ORIGIN, ip = '1.1.1.1', ua = NAVEGADOR } = {}) => {
    const headers = { 'user-agent': ua };
    if (origin) headers.origin = origin;
    if (cookie) headers.cookie = cookie;
    return api(new Request(ORIGIN + ruta, {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    }), { ip });
  };
  const entrar = async (clave = CLAVE, opts = {}) => pedir('/api/login', { method: 'POST', body: { clave }, ...opts });
  const sesion = async () => (await entrar()).headers.get('set-cookie').split(';')[0];
  return { pedir, entrar, sesion, reloj, store };
}

test('sin sesión no se ven las estadísticas', async () => {
  const { pedir } = armar();
  assert.equal((await pedir('/api/stats')).status, 401);
});

test('con la clave correcta entra y recibe una cookie protegida', async () => {
  const { entrar } = armar();
  const res = await entrar();
  assert.equal(res.status, 200);
  const cookie = res.headers.get('set-cookie');
  for (const attr of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api', 'Max-Age=28800']) {
    assert.ok(cookie.includes(attr), attr);
  }
});

test('con una clave incorrecta no entra ni recibe cookie', async () => {
  const { entrar } = armar();
  const res = await entrar('otra-cosa');
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('set-cookie'), null);
});

test('una cookie inventada o alterada no sirve', async () => {
  const { pedir, sesion } = armar();
  const real = await sesion();
  const alterada = real.slice(0, -1) + (real.endsWith('A') ? 'B' : 'A');
  assert.equal((await pedir('/api/stats', { cookie: alterada })).status, 401);
  assert.equal((await pedir('/api/stats', { cookie: 'admin=9999999999999.abc' })).status, 401);
});

test('la sesión vence a las 8 horas', async () => {
  const { pedir, sesion, reloj } = armar();
  const cookie = await sesion();
  reloj.t += 8 * 3600_000 - 1000;
  assert.equal((await pedir('/api/stats', { cookie })).status, 200);
  reloj.t += 2000;
  assert.equal((await pedir('/api/stats', { cookie })).status, 401);
});

test('después de 5 intentos fallidos bloquea esa conexión 15 minutos', async () => {
  const { entrar, reloj } = armar();
  for (let i = 0; i < 5; i++) assert.equal((await entrar('mal')).status, 401);
  assert.equal((await entrar()).status, 429);
  assert.equal((await entrar(CLAVE, { ip: '2.2.2.2' })).status, 200);
  reloj.t += 15 * 60_000 + 1000;
  assert.equal((await entrar()).status, 200);
});

test('intentos simultáneos no esquivan el bloqueo', async () => {
  const { entrar } = armar();
  const res = await Promise.all(Array.from({ length: 30 }, () => entrar('mal')));
  assert.ok(res.filter((r) => r.status === 401).length <= 5);
});

test('sin clave configurada, o con una corta, nadie entra', async () => {
  for (const env of [{}, { ...ENV, ADMIN_PASSWORD: 'corta' }, { ...ENV, SESSION_SECRET: '' }]) {
    const { entrar, pedir } = armar({ env });
    assert.equal((await entrar(env.ADMIN_PASSWORD ?? '')).status, 503);
    assert.equal((await pedir('/api/stats')).status, 503);
  }
});

test('rechaza pedidos que vienen de otro sitio', async () => {
  const { pedir } = armar();
  for (const origin of ['https://otro.test', null]) {
    const res = await pedir('/api/login', { method: 'POST', body: { clave: CLAVE }, origin });
    assert.equal(res.status, 403);
  }
});

test('salir borra la cookie', async () => {
  const { pedir } = armar();
  const res = await pedir('/api/logout', { method: 'POST' });
  assert.match(res.headers.get('set-cookie'), /^admin=;.*Max-Age=0/);
});

test('cuenta personas, visitas y consultas por día', async () => {
  const { pedir, sesion } = armar();
  const ev = (body) => pedir('/api/evento', { method: 'POST', body });
  assert.equal((await ev({ tipo: 'visita', nuevo: true })).status, 204);
  await ev({ tipo: 'visita', nuevo: false });
  await ev({ tipo: 'consulta', llegada: '2027-01-02', salida: '2027-01-09', adultos: 4, ninos: 1 });
  await ev({ tipo: 'consulta' });

  const datos = await (await pedir('/api/stats?dias=7', { cookie: await sesion() })).json();
  assert.equal(datos.dias.length, 7);
  assert.deepEqual(datos.dias.at(-1), { fecha: '2026-12-17', personas: 1, visitas: 2, consultas: 2 });
  assert.deepEqual(datos.totales, { personas: 1, visitas: 2, consultas: 2 });
  assert.deepEqual(datos.fechas, [
    { llegada: '2027-01-02', salida: '2027-01-09', adultos: 4, ninos: 1, consultada: '2026-12-17' },
  ]);
});

test('acepta consultas de hasta 6 adultos y 6 chicos, y rechaza más', async () => {
  const { pedir, sesion } = armar();
  const consulta = (adultos, ninos) => pedir('/api/evento', { method: 'POST', body: { tipo: 'consulta', llegada: '2027-01-02', salida: '2027-01-09', adultos, ninos } });
  assert.equal((await consulta(6, 6)).status, 204);
  assert.equal((await consulta(7, 0)).status, 400);
  assert.equal((await consulta(2, 7)).status, 400);
  const datos = await (await pedir('/api/stats?dias=7', { cookie: await sesion() })).json();
  assert.deepEqual(datos.fechas.map((f) => [f.adultos, f.ninos]), [[6, 6]]);
});

test('el día se cuenta con la hora argentina', async () => {
  const { pedir, sesion } = armar({ ahora: '2026-12-18T01:30:00Z' });
  await pedir('/api/evento', { method: 'POST', body: { tipo: 'visita', nuevo: true } });
  const datos = await (await pedir('/api/stats?dias=7', { cookie: await sesion() })).json();
  assert.equal(datos.dias.at(-1).fecha, '2026-12-17');
  assert.equal(datos.dias.at(-1).visitas, 1);
});

test('ignora robots', async () => {
  const { pedir, store } = armar();
  await pedir('/api/evento', { method: 'POST', body: { tipo: 'visita' }, ua: 'Googlebot/2.1' });
  await pedir('/api/evento', { method: 'POST', body: { tipo: 'visita' }, ua: 'WhatsApp/2.23' });
  assert.deepEqual(await store.list('ev/'), []);
});

test('rechaza eventos mal formados sin guardar nada', async () => {
  const { pedir, store } = armar();
  const malos = [
    'no es json',
    'null',
    { tipo: 'otra' },
    { tipo: 'consulta', llegada: '../../x', salida: '2027-01-09', adultos: 2, ninos: 0 },
    { tipo: 'consulta', llegada: '2027-01-02', salida: '2027-01-09', adultos: 99, ninos: 0 },
    'x'.repeat(5000),
  ];
  for (const body of malos) {
    assert.equal((await pedir('/api/evento', { method: 'POST', body })).status, 400);
  }
  assert.deepEqual(await store.list('ev/'), []);
});

test('una ruta desconocida da 404', async () => {
  const { pedir } = armar();
  assert.equal((await pedir('/api/nada')).status, 404);
});
