import { db } from '../db/client.js';
import {
  fetchWhoNews, fetchCdcNews, fetchNhsNews,
  fetchEcdcNews, fetchPahoNews, fetchAfricaCdcNews,
  type HealthArticle,
} from '../services/health-feeds.js';
import { fetchFdaAlerts } from '../services/openfda.js';
import { pineconeEnabled } from '../services/pinecone.js';
import { indexArticles, type StoredArticle } from './index-articles.js';

export type Source = 'WHO' | 'CDC' | 'NHS' | 'OpenFDA' | 'ECDC' | 'PAHO' | 'AfricaCDC';

const FETCHERS: Record<Source, () => Promise<HealthArticle[]>> = {
  WHO:       fetchWhoNews,
  CDC:       fetchCdcNews,
  NHS:       fetchNhsNews,
  ECDC:      fetchEcdcNews,
  PAHO:      fetchPahoNews,
  AfricaCDC: fetchAfricaCdcNews,
  OpenFDA: async () => {
    const alerts = await fetchFdaAlerts('recall', 20);
    return alerts.map(a => ({ ...a, source: 'OpenFDA' as const }));
  },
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

  if (allArticles.length === 0) {
    return { ingested: 0, skipped: 0, errors };
  }

  const inserted = await storeArticles(allArticles, { refresh: false });

  if (pineconeEnabled()) {
    try {
      await indexArticles(inserted);
    } catch (err) {
      errors.push(`Search index: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { ingested: inserted.length, skipped: allArticles.length - inserted.length, errors };
}

/** Batch insert: a single round trip instead of one query per article. Returns the rows written. */
export async function storeArticles(
  articles: HealthArticle[],
  { refresh }: { refresh: boolean }
): Promise<StoredArticle[]> {
  const params: unknown[] = [];
  const placeholders = articles
    .map((a, i) => {
      const b = i * 7;
      params.push(a.source, a.external_id, a.title, a.summary, a.url, a.published_at, a.tags);
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7})`;
    })
    .join(', ');

  const onConflict = refresh
    ? 'DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary, published_at = EXCLUDED.published_at'
    : 'DO NOTHING';

  const result = await db.query<StoredArticle>(
    `INSERT INTO health_articles (source, external_id, title, summary, url, published_at, tags)
     VALUES ${placeholders}
     ON CONFLICT (source, external_id) ${onConflict}
     RETURNING source, title, summary, url, published_at, tags`,
    params
  );
  return result.rows;
}
