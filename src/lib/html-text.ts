const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (entity, hex, dec, name) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    if (code === 0xa0) return ' ';
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

/** Feeds often carry HTML that is itself entity-encoded, so tags are removed before and after decoding. */
export function stripHtml(html: string): string {
  const removeTags = (s: string) => s.replace(/<\/?[a-z][^>]*>/gi, ' ');
  return decodeEntities(removeTags(decodeEntities(removeTags(html))))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The readable text of a page's <main>: one paragraph or list item per line,
 * headings kept as "## Heading" so chunks can name the section they came from.
 */
export function pageText(html: string): string {
  const main = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1];
  if (!main) return '';

  return main
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|nav|aside|figure|form|button|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<h1[\s\S]*?<\/h1>/gi, ' ')
    .replace(/<h[2-4]\b[^>]*>((?:(?!<(?:h[2-4]|ul|p|div)\b)[\s\S])*?)<\/h[2-4]>/gi, (_, heading: string) => `<br>## ${stripHtml(heading)}<br>`)
    .split(/<br\s*\/?>|<\/?(?:p|li|ul|ol|div|section|article|tr|dt|dd)\b[^>]*>/i)
    .map(stripHtml)
    .filter(Boolean)
    .join('\n');
}
