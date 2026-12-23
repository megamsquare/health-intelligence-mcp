// Asks every question in questions.ts of the Postgres search and, when PINECONE_API_KEY
// is set, the Pinecone search, and prints how often the right page comes back.
import { db } from '../db/client.js';
import { pineconeEnabled } from '../services/pinecone.js';
import { dbSearch, semanticSearch } from '../tools/search-health-content.js';
import { QUESTIONS } from './questions.js';

const TOP = 5;

interface Hit {
  url?: string | null;
  rank?: number;
}

async function evaluate(name: string, search: (query: string, limit: number) => Promise<Hit[]>): Promise<void> {
  const rows = await Promise.all(
    QUESTIONS.map(async ({ question, answeredBy }) => {
      const hits = await search(question, TOP);
      const position = answeredBy ? hits.findIndex(h => h.url && answeredBy.test(h.url)) + 1 : 0;
      return { question, answerable: Boolean(answeredBy), position, topScore: hits[0]?.rank, hits };
    })
  );

  const answerable = rows.filter(r => r.answerable);
  const unanswerable = rows.filter(r => !r.answerable);
  const found = (within: number) => answerable.filter(r => r.position > 0 && r.position <= within).length;
  const reciprocalRank = answerable.reduce((sum, r) => sum + (r.position ? 1 / r.position : 0), 0) / answerable.length;

  console.log(`\n${name}`);
  console.log(`  right page first:          ${found(1)}/${answerable.length}`);
  console.log(`  right page in top ${TOP}:       ${found(TOP)}/${answerable.length}`);
  console.log(`  mean reciprocal rank:      ${reciprocalRank.toFixed(2)}`);
  console.log(`  no result at all:          ${answerable.filter(r => r.hits.length === 0).length}/${answerable.length}`);
  console.log(`  answered when it shouldn't: ${unanswerable.filter(r => r.hits.length > 0).length}/${unanswerable.length}`);
  for (const r of rows) {
    const outcome = r.answerable ? (r.position ? `#${r.position}` : 'miss') : r.hits.length ? 'WRONG' : 'none, ok';
    console.log(`    ${outcome.padEnd(9)} ${(r.topScore ?? 0).toFixed(3)}  ${r.question}`);
  }
}

await evaluate('Postgres full-text search', dbSearch);
if (pineconeEnabled()) await evaluate('Pinecone semantic search', semanticSearch);
await db.end();
