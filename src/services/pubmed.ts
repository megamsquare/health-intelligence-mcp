import { stripHtml } from '../lib/html-text.js';
import { namesMedicine } from '../lib/patient-text.js';
import { TtlCache } from '../lib/cache.js';

const BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';

export interface PubMedArticle {
  external_id: string;
  title: string;
  summary: string | null;
  url: string;
  published_at: Date | null;
  tags: string[];
}

// PubMed results are stable enough to cache for 10 minutes.
const pubmedCache = new TtlCache<string, PubMedArticle[]>(10 * 60_000);

/** Abstracts by PubMed id. Structured abstracts keep their labels, e.g. "RESULTS: ...". */
export function parseAbstracts(xml: string): Map<string, string> {
  const abstracts = new Map<string, string>();
  for (const [article] of xml.matchAll(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g)) {
    const id = /<PMID[^>]*>(\d+)<\/PMID>/.exec(article)?.[1];
    const abstract = /<Abstract>([\s\S]*?)<\/Abstract>/.exec(article)?.[1];
    if (!id || !abstract) continue;
    const parts = [...abstract.matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/g)].map(([, attributes, text]) => {
      const label = /Label="([^"]+)"/.exec(attributes)?.[1];
      return label ? `${label}: ${stripHtml(text)}` : stripHtml(text);
    });
    abstracts.set(id, parts.join('\n'));
  }
  return abstracts;
}

async function fetchAbstracts(ids: string[], key: string): Promise<Map<string, string>> {
  const res = await fetch(`${BASE}/efetch.fcgi?db=pubmed&id=${ids.join(',')}&retmode=xml${key}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`PubMed abstracts returned ${res.status}`);
  return parseAbstracts(await res.text());
}

export async function searchPubMed(query: string, limit = 10): Promise<PubMedArticle[]> {
  const cacheKey = `${query.toLowerCase().trim()}:${limit}`;
  const cached = pubmedCache.get(cacheKey);
  if (cached) return cached;

  const key = process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : '';

  const searchRes = await fetch(
    `${BASE}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${limit}&retmode=json${key}`,
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!searchRes.ok) throw new Error(`PubMed search returned ${searchRes.status}`);

  const searchJson = (await searchRes.json()) as { esearchresult?: { idlist?: string[] } };
  const ids = searchJson.esearchresult?.idlist ?? [];
  if (ids.length === 0) {
    pubmedCache.set(cacheKey, []);
    return [];
  }

  // A result without its abstract is still worth returning.
  const [summaryRes, abstracts] = await Promise.all([
    fetch(`${BASE}/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json${key}`, {
      signal: AbortSignal.timeout(10_000),
    }),
    fetchAbstracts(ids, key).catch((err: unknown) => {
      console.error('[pubmed] abstracts failed:', err instanceof Error ? err.message : err);
      return new Map<string, string>();
    }),
  ]);
  if (!summaryRes.ok) throw new Error(`PubMed summary returned ${summaryRes.status}`);

  const summaryJson = (await summaryRes.json()) as { result?: Record<string, any> };
  const result = summaryJson.result ?? {};

  const articles = ids
    .map((id): PubMedArticle | null => {
      const a = result[id];
      if (!a || typeof a !== 'object' || namesMedicine(a.title ?? '')) return null;
      // Cutting sentences out of an abstract would change what the study found, so it is left out whole.
      const abstract = abstracts.get(id) ?? null;
      return {
        external_id: id,
        title: a.title ?? 'Untitled',
        summary: abstract && !namesMedicine(abstract) ? abstract : null,
        url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
        published_at: a.pubdate ? new Date(a.pubdate) : null,
        tags: Array.isArray(a.meshterms) ? a.meshterms.slice(0, 5) : [],
      };
    })
    .filter((a): a is PubMedArticle => a !== null);

  pubmedCache.set(cacheKey, articles);
  return articles;
}
