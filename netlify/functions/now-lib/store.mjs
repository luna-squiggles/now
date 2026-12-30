// Storage is one small JSON document per source.
// A store has get(key) -> { value, etag } | null and set(key, value, etag) -> saved?

/** Netlify Blobs, with conditional writes so two updates can't overwrite each other. */
export async function blobStore() {
  const { getStore } = await import('@netlify/blobs');
  const blobs = getStore({ name: 'now', consistency: 'strong' });
  return {
    async get(key) {
      const r = await blobs.getWithMetadata(key, { type: 'json' });
      return r && { value: r.data, etag: r.etag };
    },
    async set(key, value, etag) {
      const { modified } = await blobs.setJSON(key, value, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
      return modified;
    },
  };
}

/** In memory: for tests and the local preview. */
export function memoryStore(seed = {}) {
  let n = 0;
  const m = new Map(Object.entries(seed).map(([k, v]) => [k, { json: JSON.stringify(v), etag: String(++n) }]));
  return {
    async get(key) { const r = m.get(key); return r ? { value: JSON.parse(r.json), etag: r.etag } : null; },
    async set(key, value, etag) {
      if ((m.get(key)?.etag ?? undefined) !== (etag ?? undefined)) return false;
      m.set(key, { json: JSON.stringify(value), etag: String(++n) });
      return true;
    },
  };
}

/** Read, change, write; again if someone else wrote in between. Returns whether anything changed. */
export async function update(store, key, change) {
  for (let i = 0; i < 6; i++) {
    const old = await store.get(key);
    const next = await change(old?.value ?? null);
    if (next === undefined || JSON.stringify(next) === JSON.stringify(old?.value)) return false;
    if (await store.set(key, next, old?.etag)) return true;
  }
  throw new Error('storage is busy');
}
