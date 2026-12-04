const SUFFIX = /\b(inc|llc|ltd|limited|gmbh|corp|corporation|co|plc|sa|ag|bv)\b/g;
const clean = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

// shortcut: exact match on normalized company|title|location; upgrade to similarity scoring if dupes slip through
export function dedupeKey(company: string, title: string, location: string) {
  return [clean(clean(company).replace(SUFFIX, ' ')), clean(title), clean(location)].join('|');
}
