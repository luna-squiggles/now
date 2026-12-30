// POST /now/ingest: data from your own phone and computer, with the secret token.
import { handleIngest } from './now-lib/app.mjs';
import { live } from './now-lib/live.mjs';

export default async request => handleIngest(request, await live());
export const config = {
  path: '/now/ingest',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 30 },
};
