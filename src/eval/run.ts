// Asks every question in questions.ts and prints how often the right page comes back:
// by meaning alone, by keywords alone, both combined, and combined with the similarity cut-off.
import { searchPassages, type PassageMatch } from '../services/pinecone.js';
import { bestPassagePerArticle, isCloseEnough } from '../tools/search-health-content.js';
import { QUESTIONS } from './questions.js';

const TOP = 5;
const MEANING = 0;
const KEYWORDS = 1;

const byClause = (clause: typeof MEANING | typeof KEYWORDS) => (matches: PassageMatch[]) =>
  matches
    .filter(m => m._clauses[clause])
    .sort((a, b) => a._clauses[clause]!.rank - b._clauses[clause]!.rank);

const RANKINGS: Record<string, (matches: PassageMatch[]) => PassageMatch[]> = {
  'Meaning only': byClause(MEANING),
  'Keywords only': byClause(KEYWORDS),
  Combined: matches => matches,
  'Combined with cut-off (live)': matches => matches.filter(isCloseEnough),
};

const answers = await Promise.all(
  // Deep enough to recover the top results of each ranking on its own.
  QUESTIONS.map(async q => ({ ...q, matches: await searchPassages(q.question, 200) }))
);
const answerable = answers.filter(a => a.answeredBy);
const unanswerable = answers.filter(a => !a.answeredBy);

for (const [name, rank] of Object.entries(RANKINGS)) {
  const positions = answerable.map(
    a => bestPassagePerArticle(rank([...a.matches]), TOP).findIndex(hit => a.answeredBy!.test(hit.url)) + 1
  );
  const first = positions.filter(p => p === 1).length;
  const found = positions.filter(p => p > 0).length;
  const wrong = unanswerable.filter(a => rank([...a.matches]).length > 0).length;

  console.log(`\n${name}`);
  console.log(`  right page first ${first}/${answerable.length}, in top ${TOP} ${found}/${answerable.length}, answered when it shouldn't ${wrong}/${unanswerable.length}`);
  answerable.forEach((a, i) => {
    if (positions[i] !== 1) console.log(`    ${positions[i] ? `#${positions[i]}` : 'miss'}  ${a.question}`);
  });
}

const closest = (matches: PassageMatch[]) => Math.max(0, ...matches.map(m => m._clauses[MEANING]?.score ?? 0)).toFixed(3);
console.log('\nClosest similarity per question, to set MIN_SIMILARITY');
for (const a of [...answerable, ...unanswerable]) {
  console.log(`  ${closest(a.matches)}  ${a.answeredBy ? '' : '(no answer) '}${a.question}`);
}
