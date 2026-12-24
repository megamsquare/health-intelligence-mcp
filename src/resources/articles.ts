import { openingPassagesSince } from '../services/pinecone.js';

const RECENT_DAYS = 90;
const MAX_ARTICLES = 50;

/** The latest articles, newest first, each with its opening passage as the summary. */
export async function fetchRecentArticles() {
  const passages = await openingPassagesSince(Date.now() - RECENT_DAYS * 86_400_000);
  return passages
    .sort((a, b) => (b.published_ms ?? 0) - (a.published_ms ?? 0))
    .slice(0, MAX_ARTICLES)
    .map(({ source, title, chunk_text, url, published_at, tags }) => ({
      source,
      title,
      summary: chunk_text,
      url,
      published_at,
      tags,
    }));
}
