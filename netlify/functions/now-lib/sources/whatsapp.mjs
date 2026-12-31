// WhatsApp messages you sent. Counts per day: never what was said, or who to.
import { acceptDays, yearOfState } from '../daily.mjs';

export default {
  key: 'whatsapp',
  accept: acceptDays({ key: 'whatsapp', field: 'sent', max: 20000, since: true, grows: true }),
  year(state, year, { today }) {
    const t = yearOfState(state, 'sent', year, today);
    return t && { sent: t.total, since: t.since };
  },
};
