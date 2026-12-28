// Creates the Pinecone index if needed and fills it with the health guides and the
// latest news. Safe to run again: guides are refreshed in place, news is only added.
import { ensureIndex } from './services/pinecone.js';
import { fetchHealthGuides } from './services/health-guides.js';
import { ingestHealthNews, SOURCES } from './tools/ingest-health-news.js';
import { replaceArticles } from './tools/store-articles.js';

await ensureIndex();

const [news, { guides, errors }] = await Promise.all([ingestHealthNews([...SOURCES]), fetchHealthGuides()]);
const passages = await replaceArticles(guides);

console.log(`[index] ${news.ingested} new articles, ${guides.length} guides in ${passages} passages`);
for (const error of [...news.errors, ...errors]) console.error(`[index] ${error}`);
