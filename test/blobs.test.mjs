// Prueba el guardado real de Netlify contra el servidor local de pruebas de la misma librería.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getStore } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import { blobsStore } from '../netlify/lib/store.mjs';

test('el guardado de Netlify escribe, lista por prefijo y borra', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'blobs-'));
  const server = new BlobsServer({ directory, token: 't' });
  const { port } = await server.start();
  try {
    const url = `http://localhost:${port}`;
    const store = blobsStore(getStore({ name: 'depto', siteID: 'sitio', token: 't', edgeURL: url, uncachedEdgeURL: url, consistency: 'strong' }));
    await store.set('ev/2026-12-17/visita/a', '1');
    await store.set('fallos/x/1-b', '1');
    assert.deepEqual(await store.list('ev/'), ['ev/2026-12-17/visita/a']);
    await store.delete('ev/2026-12-17/visita/a');
    assert.deepEqual(await store.list('ev/'), []);
  } finally {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  }
});
