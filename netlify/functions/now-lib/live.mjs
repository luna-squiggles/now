// What the handlers need when running on Netlify.
import config from '../../../now/config.json' with { type: 'json' };
import { blobStore } from './store.mjs';

export const live = async () => ({ store: await blobStore(), now: Date.now(), env: process.env, fetch: globalThis.fetch, config });
