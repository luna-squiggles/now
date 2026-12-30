// GET /now/data.json: everything the page shows.
import { handleData } from './now-lib/app.mjs';
import { live } from './now-lib/live.mjs';

export default async request => handleData(request, await live());
export const config = { path: '/now/data.json' };
