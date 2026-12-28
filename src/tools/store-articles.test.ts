import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HealthArticle } from '../services/health-feeds.js';
import type { PassageDocument } from '../services/pinecone.js';

const upsertPassages = vi.fn<(documents: PassageDocument[]) => Promise<void>>();
const existingPassageIds = vi.fn<(ids: string[]) => Promise<Set<string>>>();
const deletePassagesFrom = vi.fn();
vi.mock('../services/pinecone.js', () => ({ upsertPassages, existingPassageIds, deletePassagesFrom }));

const { replaceArticles, storeNewArticles } = await import('./store-articles.js');

const article = (url: string | null): HealthArticle => ({
  source: 'NHS',
  external_id: 'x',
  title: 'Malaria',
  summary: 'Spread by mosquitoes.\n## Symptoms\nFever',
  url,
  published_at: new Date('2025-07-29T00:00:00Z'),
  tags: ['guide'],
});

beforeEach(() => {
  vi.clearAllMocks();
  existingPassageIds.mockResolvedValue(new Set());
});

describe('storeNewArticles', () => {
  it('puts the citation on every passage', async () => {
    expect(await storeNewArticles([article('https://www.nhs.uk/a/')])).toBe(1);
    const [passages] = upsertPassages.mock.calls[0];
    expect(passages.map(p => p._id.split('#')[1])).toEqual(['0', '1']);
    for (const p of passages) {
      expect(p).toMatchObject({
        source: 'NHS',
        title: 'Malaria',
        url: 'https://www.nhs.uk/a/',
        published_at: '2025-07-29T00:00:00.000Z',
        published_ms: Date.UTC(2025, 6, 29),
      });
    }
  });

  it('skips articles stored before', async () => {
    existingPassageIds.mockImplementation(async ids => new Set(ids.slice(0, 1)));
    expect(await storeNewArticles([article('https://www.nhs.uk/a/'), article('https://www.nhs.uk/b/')])).toBe(1);
    expect(new Set(upsertPassages.mock.calls[0][0].map(p => p.url))).toEqual(new Set(['https://www.nhs.uk/b/']));
  });

  it('stores no medicine names and never an article with one in its title', async () => {
    const guide = article('https://www.nhs.uk/a/');
    const recall = { ...article('https://www.nhs.uk/b/'), title: 'Metformin recall' };
    expect(await storeNewArticles([{ ...guide, summary: 'Rest. Take paracetamol.' }, recall])).toBe(1);
    expect(upsertPassages.mock.calls[0][0].map(p => p.chunk_text)).toEqual(['Malaria\nRest.']);
  });

  it('never stores an article that has no link to cite', async () => {
    expect(await storeNewArticles([article(null)])).toBe(0);
    expect(upsertPassages).not.toHaveBeenCalled();
  });
});

it('replaceArticles removes what a shorter new version leaves behind', async () => {
  expect(await replaceArticles([article('https://www.nhs.uk/a/')])).toBe(2);
  expect(deletePassagesFrom).toHaveBeenCalledWith('https://www.nhs.uk/a/', 2);
});
