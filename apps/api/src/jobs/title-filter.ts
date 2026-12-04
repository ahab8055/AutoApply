const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();

/** Title filter for board sources (ADR 0005). No preferred titles → keep everything. */
export function titleFilter(preferred: string[]): (title: string) => boolean {
  // users type "A, B, C" into one list item: split on commas/semicolons too
  const prefs = preferred.flatMap((p) => p.split(/[,;\n]/)).map(norm).filter(Boolean);
  if (!prefs.length) return () => true;
  return (title) => {
    const t = ` ${norm(title)} `;
    const words = t.trim().split(' ');
    // whole words plus adjacent pairs joined, so "full stack" ↔ "fullstack" match either way
    const joined = new Set([...words, ...words.slice(1).map((w, i) => words[i] + w)]);
    return prefs.some((p) => t.includes(` ${p} `) || joined.has(p.replace(/ /g, '')));
  };
}
