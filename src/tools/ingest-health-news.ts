import {
  fetchWhoNews, fetchCdcNews, fetchNhsNews,
  fetchEcdcNews, fetchPahoNews, fetchAfricaCdcNews,
  type HealthArticle,
} from '../services/health-feeds.js';
import { storeNewArticles } from './store-articles.js';

export const SOURCES = ['WHO', 'CDC', 'NHS', 'ECDC', 'PAHO', 'AfricaCDC'] as const;
export type Source = (typeof SOURCES)[number];

const FETCHERS: Record<Source, () => Promise<HealthArticle[]>> = {
  WHO:       fetchWhoNews,
  CDC:       fetchCdcNews,
  NHS:       fetchNhsNews,
  ECDC:      fetchEcdcNews,
  PAHO:      fetchPahoNews,
  AfricaCDC: fetchAfricaCdcNews,
};

export async function ingestHealthNews(
  sources: Source[]
): Promise<{ ingested: number; skipped: number; errors: string[] }> {
  // Fetch all sources in parallel.
  const settled = await Promise.allSettled(
    sources.map(source =>
      FETCHERS[source]().then(
        articles => articles,
        err => {
          throw new Error(`${source}: ${err instanceof Error ? err.message : String(err)}`);
        }
      )
    )
  );

  const errors: string[] = [];
  const allArticles: HealthArticle[] = [];

  for (const result of settled) {
    if (result.status === 'rejected') {
      errors.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
    } else {
      allArticles.push(...result.value);
    }
  }

  const ingested = await storeNewArticles(allArticles);
  return { ingested, skipped: allArticles.length - ingested, errors };
}
