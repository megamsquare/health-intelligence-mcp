import { expect, it, vi } from 'vitest';
import type { PassageMatch } from '../services/pinecone.js';

const searchPassages = vi.fn();
vi.mock('../services/pinecone.js', () => ({ searchPassages }));

const { searchHealthContent } = await import('./search-health-content.js');

const match = (article: string, chunk: number, similarity: number | null): PassageMatch => ({
  _id: `${article}#${chunk}`, _score: 0.03, chunk_text: `${article} passage ${chunk}`, chunk_number: chunk,
  source: 'NHS', title: article, url: `https://www.nhs.uk/${article}/`, tags: [],
  _clauses: [similarity === null ? null : { rank: 1, score: similarity }, { rank: 1, score: 5 }],
});

it('returns the best passage of each article, with its citation', async () => {
  searchPassages.mockResolvedValue([match('malaria', 2, 0.9), match('malaria', 0, 0.8), match('cholera', 1, 0.7)]);

  const { stored_articles } = await searchHealthContent('fever', 5, false);
  expect(stored_articles).toEqual([
    expect.objectContaining({ summary: 'malaria passage 2', url: 'https://www.nhs.uk/malaria/', source: 'NHS' }),
    expect.objectContaining({ summary: 'cholera passage 1', url: 'https://www.nhs.uk/cholera/' }),
  ]);
});

it('returns nothing when the nearest passages are too far from the question', async () => {
  searchPassages.mockResolvedValue([match('malaria', 0, 0.05), match('cholera', 0, null)]);
  expect(await searchHealthContent('premier league', 5, false)).toMatchObject({ stored_articles: [], total: 0 });
});
