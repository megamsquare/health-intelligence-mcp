import { createHash } from 'node:crypto';
import { chunkText } from '../lib/chunk-text.js';
import { deletePassagesFrom, upsertPassages, type PassageDocument } from '../services/pinecone.js';

export interface StoredArticle {
  source: string;
  title: string;
  summary: string | null;
  url: string | null;
  published_at: Date | null;
  tags: string[];
}

// Every answer is cited to one of these. Uploaded files and OpenFDA recalls have
// no page to link to, so they are never indexed.
const CITABLE_SOURCES = new Set(['WHO', 'CDC', 'NHS', 'ECDC', 'PAHO', 'AfricaCDC']);

/** Each passage carries its article's source, title and link, so a match is always citable. */
export function toPassages(article: StoredArticle): PassageDocument[] {
  const { url } = article;
  if (!url || !CITABLE_SOURCES.has(article.source)) return [];

  // Built from the link rather than the row id, so an index filled from any database stays free of duplicates.
  const idPrefix = createHash('sha256').update(url).digest('hex').slice(0, 32);

  return chunkText(article.title, article.summary ?? '').map((chunk, i) => ({
    _id: `${idPrefix}#${i}`,
    chunk_text: chunk,
    chunk_number: i,
    source: article.source,
    title: article.title,
    url,
    ...(article.published_at && { published_at: article.published_at.toISOString() }),
    tags: article.tags,
  }));
}

export async function indexArticles(articles: StoredArticle[]): Promise<number> {
  const passages = articles.flatMap(toPassages);
  if (passages.length > 0) await upsertPassages(passages);
  return passages.length;
}

/** For articles whose text can change after they were first indexed. */
export async function removeStalePassages(articles: StoredArticle[]): Promise<void> {
  for (const article of articles) {
    if (article.url) await deletePassagesFrom(article.url, toPassages(article).length);
  }
}
