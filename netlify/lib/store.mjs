// Guardado clave-valor. En memoria para las pruebas; en archivo para probar en tu compu.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function memoryStore(datos = new Map(), alGuardar = () => {}) {
  return {
    async set(key, value) { datos.set(key, value); alGuardar(datos); },
    async delete(key) { datos.delete(key); alGuardar(datos); },
    async list(prefix) { return [...datos.keys()].filter((k) => k.startsWith(prefix)); },
  };
}

export function fileStore(ruta) {
  let previo = [];
  try { previo = JSON.parse(readFileSync(ruta, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return memoryStore(new Map(previo), (datos) => {
    mkdirSync(dirname(ruta), { recursive: true });
    writeFileSync(ruta, JSON.stringify([...datos]));
  });
}

export function blobsStore(store) {
  return {
    async set(key, value) { await store.set(key, value); },
    async delete(key) { await store.delete(key); },
    async list(prefix) { return (await store.list({ prefix })).blobs.map((b) => b.key); },
  };
}
