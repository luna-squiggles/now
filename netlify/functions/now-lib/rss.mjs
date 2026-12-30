// Just enough RSS and Atom for the feeds used here.
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const point = n => { try { return String.fromCodePoint(n); } catch { return ''; } };
export const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e) =>
  (e[0] === '#' ? point(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : entities[e] ?? all));

/** A reader for one stretch of XML: tag('title') gives its text, or undefined. */
const reader = xml => name => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  if (!m) return undefined;
  const cdata = m[1].match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return (cdata ? cdata[1] : decode(m[1])).trim();
};

/**
 * { title, items }, where each item is { tag, note }. What people wrote (descriptions, summaries,
 * post bodies) is cut out before anything else is read, so it can't be stored by accident.
 * note(text, tag) may take one thing from it on the way past.
 */
export function readFeed(xml, note = () => undefined) {
  const notes = [];
  const bare = xml.replace(/<(description|content:encoded|content|summary)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g, (_, tag, text) => `<note->${notes.push(note(text, tag)) - 1}</note->`);
  const [head] = bare.split(/<(?:item|entry)[\s>]/);
  const items = [...bare.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map(([, , item]) => ({
    tag: reader(item), href: decode(item.match(/<link\s(?![^>]*rel="(?!alternate))[^>]*href="([^"]+)"/)?.[1] ?? ''),
    note: [...item.matchAll(/<note->(\d+)<\/note->/g)].map(m => notes[m[1]]).find(x => x != null),
  }));
  return { title: reader(head)('title'), items };
}

/** How many words a post's HTML has. Null when the feed only carries the start of it. */
export function countWords(xml) {
  const cdata = xml.match(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/);
  const html = cdata ? cdata[1] : decode(xml);
  const plain = decode(html.replace(/<(style|script|svg)[\s>][\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(a|abbr|b|code|em|i|mark|s|small|span|strong|sub|sup|u)(\s[^>]*)?>/gi, '').replace(/<[^>]*>/g, ' ')).trim();
  if (/(\[…\]|\[\.\.\.\]|(read more|continue reading)\W*)$/i.test(plain)) return null;
  return plain.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length || null;
}
