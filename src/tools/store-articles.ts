import { createHash } from 'node:crypto';
import { chunkText } from '../lib/chunk-text.js';
import type { HealthArticle } from '../services/health-feeds.js';
import { deletePassagesFrom, existingPassageIds, upsertPassages, type PassageDocument } from '../services/pinecone.js';

type CitableArticle = HealthArticle & { url: string };

/** Every answer is cited, so an article without a link is never stored. */
const isCitable = (article: HealthArticle): article is CitableArticle => Boolean(article.url);

// Built from the link, so storing the same article again replaces it instead of duplicating it.
const passageId = (url: string, chunk: number) =>
  `${createHash('sha256').update(url).digest('hex').slice(0, 32)}#${chunk}`;

/** Each passage carries its article's source, title and link, so any match can be cited. */
function toPassages({ source, title, summary, url, published_at, tags }: CitableArticle): PassageDocument[] {
  return chunkText(title, summary ?? '').map((chunk, i) => ({
    _id: passageId(url, i),
    chunk_text: chunk,
    chunk_number: i,
    source,
    title,
    url,
    ...(published_at && { published_at: published_at.toISOString(), published_ms: published_at.getTime() }),
    tags,
  }));
}

/** Stores the articles not stored before and returns how many there were. */
export async function storeNewArticles(articles: HealthArticle[]): Promise<number> {
  const citable = articles.filter(isCitable);
  if (citable.length === 0) return 0;

  const existing = await existingPassageIds(citable.map(a => passageId(a.url, 0)));
  const added = citable.filter(a => !existing.has(passageId(a.url, 0)));
  if (added.length > 0) await upsertPassages(added.flatMap(toPassages));
  return added.length;
}

/** Stores articles whose text can change, replacing the earlier version. Returns the number of passages. */
export async function replaceArticles(articles: HealthArticle[]): Promise<number> {
  const versions = articles.filter(isCitable).map(a => ({ url: a.url, passages: toPassages(a) }));
  await upsertPassages(versions.flatMap(v => v.passages));
  // A shorter new version leaves passages of the old one behind.
  for (const { url, passages } of versions) await deletePassagesFrom(url, passages.length);
  return versions.reduce((sum, v) => sum + v.passages.length, 0);
}
