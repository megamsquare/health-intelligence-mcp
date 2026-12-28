import { db } from '../db/client.js';

// Never shown: uploads and US drug recalls name medicines, and have no public link to cite.
export const SHOWN_SOURCES = `source NOT IN ('Upload', 'OpenFDA')`;

export interface RecentArticle {
  id: string;
  source: string;
  title: string;
  summary: string | null;
  url: string | null;
  published_at: string | null;
  ingested_at: string;
  tags: string[];
}

export async function fetchRecentArticles(): Promise<RecentArticle[]> {
  const result = await db.query<RecentArticle>(
    `SELECT id, source, title, summary, url,
            published_at, ingested_at, tags
     FROM health_articles
     WHERE ${SHOWN_SOURCES}
     ORDER BY ingested_at DESC
     LIMIT 50`
  );
  return result.rows;
}
