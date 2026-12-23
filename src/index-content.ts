// Fetches the health guides and latest news into Postgres, then builds the
// Pinecone index from everything stored. Safe to run again: it refreshes in place.
import { db } from './db/client.js';
import { ensureIndex } from './services/pinecone.js';
import { fetchHealthGuides } from './services/health-guides.js';
import { indexArticles, removeStalePassages, type StoredArticle } from './tools/index-articles.js';
import { ingestHealthNews, storeArticles } from './tools/ingest-health-news.js';

await ensureIndex();

const [news, { guides, errors }] = await Promise.all([
  ingestHealthNews(['WHO', 'CDC', 'NHS', 'ECDC', 'PAHO', 'AfricaCDC']),
  fetchHealthGuides(),
]);
const storedGuides = guides.length ? await storeArticles(guides, { refresh: true }) : [];

const { rows } = await db.query<StoredArticle>(
  'SELECT source, title, summary, url, published_at, tags FROM health_articles'
);
const passages = await indexArticles(rows);
await removeStalePassages(storedGuides);

console.log(`[index] ${news.ingested} new articles, ${storedGuides.length} guides, ${passages} passages indexed`);
for (const error of [...news.errors, ...errors]) console.error(`[index] ${error}`);
await db.end();
