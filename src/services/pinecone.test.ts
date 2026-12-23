import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PassageDocument } from './pinecone.js';

const passage = (i: number): PassageDocument => ({
  _id: `a#${i}`, chunk_text: 't', chunk_number: i, source: 'NHS', title: 'T', url: 'https://x', tags: [],
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('pinecone', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let pinecone: typeof import('./pinecone.js');

  beforeEach(async () => {
    vi.resetModules();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    pinecone = await import('./pinecone.js');
  });
  afterEach(() => vi.unstubAllGlobals());

  const bodyOf = (call: number) => JSON.parse(String(fetchMock.mock.calls[call][1]?.body));

  it('looks the host up once and sends at most 96 passages per request', async () => {
    fetchMock.mockImplementation(async url => json(String(url).includes('api.pinecone.io') ? { host: 'h.io' } : {}));
    await pinecone.upsertPassages(Array.from({ length: 100 }, (_, i) => passage(i)));

    expect(fetchMock.mock.calls.map(c => c[0])).toEqual([
      'https://api.pinecone.io/indexes/health-content',
      'https://h.io/namespaces/articles/documents/upsert',
      'https://h.io/namespaces/articles/documents/upsert',
    ]);
    expect(bodyOf(1).documents).toHaveLength(96);
    expect(bodyOf(2).documents).toHaveLength(4);
  });

  it('searches by meaning on the passage text', async () => {
    const match = { ...passage(0), _score: 0.8 };
    fetchMock.mockResolvedValueOnce(json({ host: 'h.io' })).mockResolvedValueOnce(json({ matches: [match] }));
    expect(await pinecone.searchPassages('fever', 5)).toEqual([match]);
    expect(bodyOf(1)).toMatchObject({ top_k: 5, score_by: [{ type: 'embed', fields: ['chunk_text'], query: 'fever' }] });
  });

  it('creates the index when it is missing', async () => {
    fetchMock
      .mockResolvedValueOnce(json({}, 404))
      .mockResolvedValueOnce(json({}, 201))
      .mockResolvedValueOnce(json({ status: { ready: true } }));
    await pinecone.ensureIndex();
    expect(bodyOf(1)).toMatchObject({ name: 'health-content', deployment: { region: 'us-east-1' } });
  });

  it('reports a refused request', async () => {
    fetchMock.mockResolvedValueOnce(json({ host: 'h.io' })).mockResolvedValueOnce(json({ error: 'limit' }, 429));
    await expect(pinecone.searchPassages('x', 1)).rejects.toThrow('Pinecone search returned 429');
  });
});
