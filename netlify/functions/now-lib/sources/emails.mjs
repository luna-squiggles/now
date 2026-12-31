// Emails sent and received. Counts per day: never who, or what about.
import { acceptDays, yearOfState } from '../daily.mjs';
import { object } from '../util.mjs';

const any = v => v, one = name => acceptDays({ key: `emails.${name}`, field: 'emails', max: 50000, since: true, grows: true });
const checks = { sent: one('sent'), received: one('received') };

export default {
  key: 'emails',
  accept(payload, state, ctx) {
    const { sent, received, ...shared } = object(payload, { asOf: any, timezone: any, since: any, sent: any, received: any }, 'emails');
    const take = (name, days) => checks[name]({ ...shared, days }, state?.[name], ctx);
    return { sent: take('sent', sent), received: take('received', received) };
  },
  year(state, year, { today }) {
    const [sent, received] = ['sent', 'received'].map(k => yearOfState(state?.[k], 'emails', year, today));
    return sent && { sent: sent.total, received: received?.total ?? null, since: sent.since };
  },
};
