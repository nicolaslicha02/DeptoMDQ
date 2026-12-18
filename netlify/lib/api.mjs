import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const SESION_SEG = 8 * 3600;
const BLOQUEO_MS = 15 * 60_000;
const MAX_FALLOS = 5;
const ROBOTS = /bot|crawl|spider|preview|whatsapp|facebookexternalhit|headless|curl|wget|python/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const diaArgentina = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });

const json = (status, cuerpo, headers = {}) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
const vacio = (headers = {}) => new Response(null, { status: 204, headers });

const cookieSesion = (valor, maxAge) =>
  `admin=${valor}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=${maxAge}`;

const sha = (texto) => createHash('sha256').update(texto).digest();
const iguales = (a, b) => timingSafeEqual(sha(a), sha(b));

const entero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const fechaValida = (v) => typeof v === 'string' && FECHA.test(v) && !Number.isNaN(Date.parse(v));

async function leerJson(req) {
  const texto = await req.text();
  if (texto.length > 2000) return null;
  try {
    const dato = JSON.parse(texto);
    return dato && typeof dato === 'object' ? dato : null;
  } catch {
    return null;
  }
}

export function crearApi({ store, env, now = Date.now }) {
  const configurado = () => (env.ADMIN_PASSWORD?.length ?? 0) >= 12 && (env.SESSION_SECRET?.length ?? 0) >= 32;
  const firmar = (texto) => createHmac('sha256', env.SESSION_SECRET).update(texto).digest('base64url');
  const hoy = () => diaArgentina.format(now());

  function sesionValida(req) {
    const valor = /(?:^|;\s*)admin=([^;]+)/.exec(req.headers.get('cookie') ?? '')?.[1];
    if (!valor) return false;
    const [vence, firma] = valor.split('.');
    // La firma incluye la clave: al cambiar la clave se cierran todas las sesiones.
    return Boolean(firma) && iguales(firma, firmar(`${vence}|${env.ADMIN_PASSWORD}`)) && Number(vence) > now();
  }

  async function login(req, ip) {
    const prefijo = `fallos/${firmar(ip ?? 'sin-ip')}/`;
    // Se anota el intento ANTES de mirar la clave, así muchos pedidos a la vez no esquivan el límite.
    await store.set(`${prefijo}${now()}-${randomUUID()}`, '1');
    const recientes = (await store.list(prefijo)).filter(
      (k) => Number(k.slice(prefijo.length).split('-')[0]) > now() - BLOQUEO_MS,
    );
    if (recientes.length > MAX_FALLOS) {
      return json(429, { error: 'Demasiados intentos. Probá de nuevo en 15 minutos.' });
    }

    const cuerpo = await leerJson(req);
    if (typeof cuerpo?.clave !== 'string' || !iguales(cuerpo.clave, env.ADMIN_PASSWORD)) {
      return json(401, { error: 'Clave incorrecta.' });
    }
    for (const k of await store.list(prefijo)) await store.delete(k);
    const vence = now() + SESION_SEG * 1000;
    return json(200, { ok: true }, {
      'set-cookie': cookieSesion(`${vence}.${firmar(`${vence}|${env.ADMIN_PASSWORD}`)}`, SESION_SEG),
    });
  }

  async function evento(req) {
    if (ROBOTS.test(req.headers.get('user-agent') ?? '')) return vacio();
    const e = await leerJson(req);
    let detalle;
    if (e?.tipo === 'visita') {
      detalle = e.nuevo === true ? 'visita-nueva' : 'visita';
    } else if (e?.tipo === 'consulta') {
      if (e.llegada === undefined && e.salida === undefined) {
        detalle = 'consulta/sin-fechas';
      } else if (fechaValida(e.llegada) && fechaValida(e.salida) && entero(e.adultos, 1, 6) && entero(e.ninos, 0, 6)) {
        detalle = `consulta/${e.llegada}_${e.salida}_${e.adultos}_${e.ninos}`;
      }
    }
    if (!detalle) return json(400, { error: 'Evento inválido.' });
    await store.set(`ev/${hoy()}/${detalle}/${randomUUID()}`, '1');
    return vacio();
  }

  async function estadisticas(url) {
    const cuantos = [7, 30, 90].includes(Number(url.searchParams.get('dias'))) ? Number(url.searchParams.get('dias')) : 30;
    const ultimo = Date.parse(hoy());
    const dias = Array.from({ length: cuantos }, (_, i) => ({
      fecha: new Date(ultimo - (cuantos - 1 - i) * 86_400_000).toISOString().slice(0, 10),
      personas: 0, visitas: 0, consultas: 0,
    }));
    const porFecha = new Map(dias.map((d) => [d.fecha, d]));
    const fechas = [];

    for (const key of await store.list('ev/')) {
      const [, fecha, tipo, extra] = key.split('/');
      const dia = porFecha.get(fecha);
      if (!dia) continue;
      if (tipo === 'consulta') {
        dia.consultas++;
        if (extra !== 'sin-fechas') {
          const [llegada, salida, adultos, ninos] = extra.split('_');
          fechas.push({ llegada, salida, adultos: Number(adultos), ninos: Number(ninos), consultada: fecha });
        }
      } else {
        dia.visitas++;
        if (tipo === 'visita-nueva') dia.personas++;
      }
    }

    const totales = { personas: 0, visitas: 0, consultas: 0 };
    for (const d of dias) for (const campo in totales) totales[campo] += d[campo];
    fechas.sort((a, b) => b.consultada.localeCompare(a.consultada) || a.llegada.localeCompare(b.llegada));
    return json(200, { dias, totales, fechas });
  }

  return async function api(req, contexto = {}) {
    const url = new URL(req.url);
    const ruta = `${req.method} ${url.pathname}`;

    if (req.method === 'POST' && req.headers.get('origin') !== url.origin) {
      return json(403, { error: 'Origen no permitido.' });
    }
    if (ruta === 'POST /api/evento') return evento(req);
    if (ruta === 'POST /api/logout') return vacio({ 'set-cookie': cookieSesion('', 0) });
    if (ruta !== 'POST /api/login' && ruta !== 'GET /api/stats') return json(404, { error: 'No existe.' });

    if (!configurado()) return json(503, { error: 'El panel todavía no está configurado.' });
    if (ruta === 'POST /api/login') return login(req, contexto.ip);
    if (!sesionValida(req)) return json(401, { error: 'Iniciá sesión.' });
    return estadisticas(url);
  };
}
