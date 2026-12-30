// Every hour, so films are picked up even when nobody visits.
import { build } from './now-lib/app.mjs';
import { live } from './now-lib/live.mjs';

export default async () => { await build(await live()); };
export const config = { schedule: '@hourly' };
