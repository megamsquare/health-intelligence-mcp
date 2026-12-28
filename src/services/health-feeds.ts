import { decodeEntities, stripHtml } from '../lib/html-text.js';

export interface HealthArticle {
  source: string;
  external_id: string;
  title: string;
  summary: string | null;
  url: string | null;
  published_at: Date | null;
  tags: string[];
}

// WHO's RSS address now returns an error page; its news list comes from the JSON API behind who.int.
export async function fetchWhoNews(): Promise<HealthArticle[]> {
  const res = await fetch(
    'https://www.who.int/api/news/newsitems?$top=20&$orderby=PublicationDateAndTime%20desc',
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) throw new Error(`WHO news returned ${res.status}`);
  const { value } = (await res.json()) as {
    value: { Id: string; Title: string; ItemDefaultUrl: string; PublicationDateAndTime: string }[];
  };
  return value.map(item => ({
    source: 'WHO',
    external_id: item.Id,
    title: stripHtml(item.Title),
    summary: null,
    url: `https://www.who.int/news/item${item.ItemDefaultUrl}`,
    published_at: new Date(item.PublicationDateAndTime),
    tags: [],
  }));
}

export async function fetchCdcNews(): Promise<HealthArticle[]> {
  const res = await fetch('https://tools.cdc.gov/api/v2/resources/media/132608.rss', {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`CDC feed returned ${res.status}`);
  return parseRss(await res.text(), 'CDC');
}

export async function fetchNhsNews(): Promise<HealthArticle[]> {
  // NHS deprecated their RSS feed (410). UKHSA is the direct successor for UK public health news.
  const res = await fetch(
    'https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=uk-health-security-agency',
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) throw new Error(`UKHSA feed returned ${res.status}`);
  return parseAtom(await res.text(), 'NHS');
}

function parseRss(xml: string, source: string): HealthArticle[] {
  const items: HealthArticle[] = [];

  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const item = match[1];
    const title = extractCdata(item, 'title');
    const link = extractCdata(item, 'link');
    const description = extractCdata(item, 'description');
    const pubDate = extractCdata(item, 'pubDate');
    const guid = extractCdata(item, 'guid') ?? link;

    if (!title || !guid) continue;

    items.push({
      source,
      external_id: guid.trim(),
      title: stripHtml(title),
      summary: description ? stripHtml(description).slice(0, 500) : null,
      url: link ? decodeEntities(link.trim()) : null,
      published_at: pubDate ? new Date(pubDate) : null,
      tags: [],
    });
  }

  return items.slice(0, 20);
}

function parseAtom(xml: string, source: string): HealthArticle[] {
  const items: HealthArticle[] = [];

  for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const entry = match[1];
    const title = extractTag(entry, 'title');
    const id = extractTag(entry, 'id');
    const updated = extractTag(entry, 'updated');
    const summary = extractTag(entry, 'summary');

    const linkMatch = entry.match(/<link[^>]+rel="alternate"[^>]+href="([^"]+)"/);
    const url = linkMatch ? decodeEntities(linkMatch[1]) : null;

    if (!title || !id) continue;

    items.push({
      source,
      external_id: id.trim(),
      title: stripHtml(title),
      summary: summary ? stripHtml(summary).slice(0, 500) : null,
      url,
      published_at: updated ? new Date(updated) : null,
      tags: [],
    });
  }

  return items.slice(0, 20);
}

function extractTag(xml: string, tag: string): string | null {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
  return m ? m[1]?.trim() ?? null : null;
}

function extractCdata(xml: string, tag: string): string | null {
  const m = xml.match(
    new RegExp(
      `<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>|<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`
    )
  );
  return m ? (m[1] ?? m[2] ?? null)?.trim() ?? null : null;
}

export async function fetchEcdcNews(): Promise<HealthArticle[]> {
  const res = await fetch(
    'https://www.ecdc.europa.eu/en/taxonomy/term/1307/feed',
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) throw new Error(`ECDC feed returned ${res.status}`);
  return parseRss(await res.text(), 'ECDC');
}

export async function fetchPahoNews(): Promise<HealthArticle[]> {
  const res = await fetch(
    'https://www.paho.org/en/rss.xml',
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) throw new Error(`PAHO feed returned ${res.status}`);
  return parseRss(await res.text(), 'PAHO');
}

export async function fetchAfricaCdcNews(): Promise<HealthArticle[]> {
  const res = await fetch(
    'https://africacdc.org/feed/',
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) throw new Error(`Africa CDC feed returned ${res.status}`);
  return parseRss(await res.text(), 'AfricaCDC');
}
