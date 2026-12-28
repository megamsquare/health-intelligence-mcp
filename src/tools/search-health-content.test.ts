import { expect, it, vi } from 'vitest';

const { query } = vi.hoisted(() => ({ query: vi.fn().mockResolvedValue({ rows: [] }) }));
vi.mock('../db/client.js', () => ({ db: { query } }));

const { searchHealthContent } = await import('./search-health-content.js');
const { fetchRecentArticles } = await import('../resources/articles.js');

it('leaves uploads and US drug recalls out of both searches and the recent articles', async () => {
  await searchHealthContent('malaria', 5, false);
  await fetchRecentArticles();
  expect(query).toHaveBeenCalledTimes(3);
  for (const [sql] of query.mock.calls) expect(sql).toMatch(/WHERE source NOT IN \('Upload', 'OpenFDA'\)/);
});
