// Servidor para probar la página en tu compu: npm run dev
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { crearApi } from '../netlify/lib/api.mjs';
import { fileStore } from '../netlify/lib/store.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const publico = join(raiz, 'public');
const envPath = join(raiz, '.env');

// La primera vez crea claves solo para tu compu (.env no se sube a GitHub).
if (!existsSync(envPath)) {
  await writeFile(envPath, `ADMIN_PASSWORD=${randomBytes(12).toString('base64url')}\nSESSION_SECRET=${randomBytes(32).toString('base64url')}\n`);
  console.log('Creé el archivo .env con la clave del panel.');
}
process.loadEnvFile(envPath);

// Las mismas cabeceras de seguridad que aplica Netlify.
const csp = /Content-Security-Policy = "([^"]+)"/.exec(readFileSync(join(raiz, 'netlify.toml'), 'utf8'))[1];
const api = crearApi({ store: fileStore(join(raiz, '.data', 'eventos.json')), env: process.env });
const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
// Con --celular se puede entrar desde el teléfono (misma red WiFi). El panel queda solo en la compu.
const celular = process.argv.includes('--celular');
const puerto = Number(process.env.PORT) || (celular ? 8889 : 8888);

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    if (!local && /^\/api\/(login|logout|stats)/.test(url.pathname)) return res.writeHead(404).end('No encontrado');

    if (url.pathname.startsWith('/api/')) {
      const partes = [];
      let largo = 0;
      for await (const parte of req) {
        if ((largo += parte.length) > 10_000) return res.writeHead(413).end();
        partes.push(parte);
      }
      const respuesta = await api(new Request(url, {
        method: req.method,
        headers: req.headers,
        body: req.method === 'POST' ? Buffer.concat(partes) : undefined,
      }), { ip: req.socket.remoteAddress });
      res.writeHead(respuesta.status, Object.fromEntries(respuesta.headers));
      return res.end(Buffer.from(await respuesta.arrayBuffer()));
    }

    let ruta = decodeURIComponent(url.pathname);
    if (ruta === '/admin') return res.writeHead(301, { location: '/admin/' }).end();
    if (ruta.endsWith('/')) ruta += 'index.html';
    const archivo = resolve(publico, '.' + ruta);
    if (!archivo.startsWith(publico + sep)) return res.writeHead(404).end();
    // Se compara el archivo final (no la dirección escrita) para que no se esquive con //admin o %61dmin.
    if (!local && archivo.toLowerCase().startsWith(join(publico, 'admin').toLowerCase())) return res.writeHead(404).end('No encontrado');
    const contenido = await readFile(archivo);
    res.writeHead(200, { 'content-type': tipos[extname(archivo)] ?? 'application/octet-stream', 'content-security-policy': csp });
    res.end(contenido);
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'EISDIR') return res.writeHead(404).end('No encontrado');
    console.error(e);
    res.writeHead(500).end('Error');
  }
}).listen(puerto, celular ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Página: http://localhost:${puerto}\nPanel:  http://localhost:${puerto}/admin/`);
  if (!celular) return;
  for (const r of Object.values(networkInterfaces()).flat()) {
    if (r.family === 'IPv4' && !r.internal) console.log(`En el celular: http://${r.address}:${puerto}`);
  }
});
