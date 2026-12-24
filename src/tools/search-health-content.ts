import { searchPubMed, type PubMedArticle } from '../services/pubmed.js';
import { searchPassages, type PassageMatch } from '../services/pinecone.js';
import { TtlCache } from '../lib/cache.js';

interface SearchResult {
  stored_articles: ReturnType<typeof bestPassagePerArticle>;
  pubmed_articles: PubMedArticle[];
  total: number;
  hint?: string;
}

// Cache results for 5 minutes — health headlines don't change that fast.
const cache = new TtlCache<string, SearchResult>(5 * 60_000);

// Pinecone always returns its nearest passages, however far off they are. Below this
// similarity a passage doesn't answer the question, and no result is the right result.
// Set from `npm run eval-search`: the lowest right answer scored 0.252, the closest unrelated question 0.246.
const MIN_SIMILARITY = 0.25;

// Several passages of one article can match, so more are fetched than articles are returned.
const PASSAGES_PER_ARTICLE = 4;

export const isCloseEnough = ({ _clauses: [meaning] }: PassageMatch) => (meaning?.score ?? 0) >= MIN_SIMILARITY;

/** One result per article, carrying the passage that matched best. Matches arrive best first. */
export function bestPassagePerArticle(matches: PassageMatch[], limit: number) {
  const best = new Map<string, PassageMatch>();
  for (const match of matches) if (!best.has(match.url)) best.set(match.url, match);

  return [...best.values()].slice(0, limit).map(m => ({
    source: m.source,
    title: m.title,
    summary: m.chunk_text,
    url: m.url,
    published_at: m.published_at ?? null,
    tags: m.tags,
    rank: m._score,
  }));
}

async function searchStored(query: string, limit: number) {
  const matches = await searchPassages(query, limit * PASSAGES_PER_ARTICLE);
  return bestPassagePerArticle(matches.filter(isCloseEnough), limit);
}

export async function searchHealthContent(
  query: string,
  limit: number,
  includePubMed: boolean
): Promise<SearchResult> {
  const cacheKey = `${query.toLowerCase().trim()}:${limit}:${includePubMed}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const cappedLimit = Math.min(limit, 20);

  const [rows, pubmedArticles] = await Promise.all([
    searchStored(query, cappedLimit),
    includePubMed
      ? searchPubMed(query, Math.min(limit, 10)).catch(() => [] as Awaited<ReturnType<typeof searchPubMed>>)
      : Promise.resolve([] as Awaited<ReturnType<typeof searchPubMed>>),
  ]);

  const result = {
    stored_articles: rows,
    pubmed_articles: pubmedArticles,
    total: rows.length + pubmedArticles.length,
    hint:
      rows.length === 0
        ? 'Nothing in the library answers this. Set include_pubmed: true for live PubMed research, or call ingest_health_news to fetch the latest news.'
        : undefined,
  };

  cache.set(cacheKey, result);
  return result;
}
