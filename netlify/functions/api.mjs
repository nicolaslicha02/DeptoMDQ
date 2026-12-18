import { getStore } from '@netlify/blobs';
import { crearApi } from '../lib/api.mjs';
import { blobsStore } from '../lib/store.mjs';

export default async function handler(req, context) {
  const api = crearApi({
    store: blobsStore(getStore({ name: 'depto', consistency: 'strong' })),
    env: process.env,
  });
  return api(req, { ip: context.ip });
}

export const config = { path: '/api/*' };
