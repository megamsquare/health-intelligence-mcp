import { describe, expect, it } from 'vitest';
import { toPassages, type StoredArticle } from './index-articles.js';

const article: StoredArticle = {
  source: 'NHS',
  title: 'Malaria',
  summary: 'Spread by mosquitoes.\n## Symptoms\nFever',
  url: 'https://www.nhs.uk/conditions/malaria/',
  published_at: new Date('2025-07-29T00:00:00Z'),
  tags: ['guide'],
};

describe('toPassages', () => {
  it('puts the citation on every passage', () => {
    const passages = toPassages(article);
    expect(passages.map(p => p._id.split('#')[1])).toEqual(['0', '1']);
    expect(new Set(passages.map(p => p._id.split('#')[0])).size).toBe(1);
    for (const p of passages) {
      expect(p).toMatchObject({
        source: 'NHS',
        title: 'Malaria',
        url: 'https://www.nhs.uk/conditions/malaria/',
        published_at: '2025-07-29T00:00:00.000Z',
      });
    }
  });

  it('never indexes uploads, OpenFDA recalls or anything without a link', () => {
    expect(toPassages({ ...article, source: 'Upload' })).toEqual([]);
    expect(toPassages({ ...article, source: 'OpenFDA' })).toEqual([]);
    expect(toPassages({ ...article, url: null })).toEqual([]);
  });
});
