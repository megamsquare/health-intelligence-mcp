import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PassageMatch } from '../services/pinecone.js';

const query = vi.fn();
const searchPassages = vi.fn();
const pineconeEnabled = vi.fn();
vi.mock('../db/client.js', () => ({ db: { query } }));
vi.mock('../services/pinecone.js', () => ({ searchPassages, pineconeEnabled }));

const { searchHealthContent } = await import('./search-health-content.js');

const match = (article: string, chunk: number, score: number): PassageMatch => ({
  _id: `${article}#${chunk}`, _score: score, chunk_text: `${article} passage ${chunk}`,
  chunk_number: chunk, source: 'NHS', title: article, url: `https://www.nhs.uk/${article}/`, tags: [],
});

describe('searchHealthContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.mockResolvedValue({ rows: [{ title: 'from postgres' }] });
  });

  it('returns the best passage of each article, with its citation', async () => {
    pineconeEnabled.mockReturnValue(true);
    searchPassages.mockResolvedValue([match('malaria', 2, 0.9), match('malaria', 0, 0.8), match('cholera', 1, 0.7)]);

    const { stored_articles } = await searchHealthContent('fever', 5, false);
    expect(stored_articles).toEqual([
      expect.objectContaining({ summary: 'malaria passage 2', url: 'https://www.nhs.uk/malaria/', source: 'NHS' }),
      expect.objectContaining({ summary: 'cholera passage 1', url: 'https://www.nhs.uk/cholera/' }),
    ]);
    expect(query).not.toHaveBeenCalled();
  });

  it('uses Postgres when Pinecone fails', async () => {
    pineconeEnabled.mockReturnValue(true);
    searchPassages.mockRejectedValue(new Error('429'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await searchHealthContent('pinecone down', 5, false)).stored_articles).toEqual([{ title: 'from postgres' }]);
  });

  it('uses Postgres when no Pinecone key is set', async () => {
    pineconeEnabled.mockReturnValue(false);
    expect((await searchHealthContent('no key', 5, false)).stored_articles).toEqual([{ title: 'from postgres' }]);
    expect(searchPassages).not.toHaveBeenCalled();
  });
});
