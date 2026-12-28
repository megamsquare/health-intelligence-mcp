// The health content store: Pinecone's Documents API over REST. Pinecone embeds both the
// stored passages and the queries (integrated embedding), so no vectors are handled here.
if (!process.env.PINECONE_API_KEY) throw new Error('PINECONE_API_KEY environment variable is required');
const apiKey: string = process.env.PINECONE_API_KEY;

const API_VERSION = '2026-10';
const INDEX_NAME = 'health-content';
const NAMESPACE = 'articles';
const EMBEDDING_MODEL = 'llama-text-embed-v2';
const EMBEDDED_UPSERT_LIMIT = 96;
const FETCH_LIMIT = 1000;

export interface PassageDocument {
  _id: string;
  chunk_text: string;
  chunk_number: number;
  source: string;
  title: string;
  url: string;
  published_at?: string;
  /** The same date as a number, because Pinecone's range filters only take numbers. */
  published_ms?: number;
  tags: string[];
}

interface ClauseScore {
  rank: number;
  score: number;
}

export type PassageMatch = PassageDocument & {
  _score: number;
  /** How the meaning ranking and the keyword ranking each placed this passage; null when one didn't find it. */
  _clauses: [meaning: ClauseScore | null, keywords: ClauseScore | null];
};

async function request(url: string, body?: unknown): Promise<Response> {
  return fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Api-Key': apiKey,
      'Content-Type': 'application/json',
      'X-Pinecone-Api-Version': API_VERSION,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
}

async function assertOk(res: Response, action: string): Promise<Response> {
  if (!res.ok) throw new Error(`Pinecone ${action} returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}

let host: string | undefined;

async function documentsUrl(operation: 'upsert' | 'search' | 'delete' | 'fetch'): Promise<string> {
  if (!host) {
    const res = await assertOk(await request(`https://api.pinecone.io/indexes/${INDEX_NAME}`), 'describe index');
    host = ((await res.json()) as { host: string }).host;
  }
  return `https://${host}/namespaces/${NAMESPACE}/documents/${operation}`;
}

/** Creates the index when it doesn't exist yet and waits until it accepts requests. */
export async function ensureIndex(): Promise<void> {
  const describeUrl = `https://api.pinecone.io/indexes/${INDEX_NAME}`;
  let res = await request(describeUrl);
  if (res.status === 404) {
    // The free plan only has AWS us-east-1.
    await assertOk(
      await request('https://api.pinecone.io/indexes', {
        name: INDEX_NAME,
        schema: {
          fields: {
            chunk_text: {
              type: 'string',
              embed: { model: EMBEDDING_MODEL },
              full_text_search: { language: 'en', stemming: true, stop_words: true },
            },
          },
        },
        deployment: { deployment_type: 'managed', cloud: 'aws', region: 'us-east-1' },
      }),
      'create index'
    );
    res = await request(describeUrl);
  }

  for (let attempt = 0; attempt < 30; attempt++) {
    const index = (await (await assertOk(res, 'describe index')).json()) as { status: { ready: boolean } };
    if (index.status.ready) return;
    await new Promise(resolve => setTimeout(resolve, 2_000));
    res = await request(describeUrl);
  }
  throw new Error('Pinecone index was not ready after 60 seconds');
}

export async function upsertPassages(documents: PassageDocument[]): Promise<void> {
  const url = await documentsUrl('upsert');
  for (let i = 0; i < documents.length; i += EMBEDDED_UPSERT_LIMIT) {
    await assertOk(await request(url, { documents: documents.slice(i, i + EMBEDDED_UPSERT_LIMIT) }), 'upsert');
  }
}

/** Removes the passages left over when an updated article now splits into fewer of them. */
export async function deletePassagesFrom(articleUrl: string, chunkNumber: number): Promise<void> {
  const filter = { url: { $eq: articleUrl }, chunk_number: { $gte: chunkNumber } };
  await assertOk(await request(await documentsUrl('delete'), { filter }), 'delete');
}

async function fetchPassages(selection: { ids: string[] } | { filter: object; limit: number }): Promise<PassageDocument[]> {
  const res = await assertOk(await request(await documentsUrl('fetch'), selection), 'fetch');
  return Object.values(((await res.json()) as { documents: Record<string, PassageDocument> }).documents);
}

export async function existingPassageIds(ids: string[]): Promise<Set<string>> {
  return new Set((await fetchPassages({ ids })).map(p => p._id));
}

/** The opening passage of every article published since the given time. */
export async function openingPassagesSince(since: number): Promise<PassageDocument[]> {
  return fetchPassages({ filter: { chunk_number: { $eq: 0 }, published_ms: { $gte: since } }, limit: FETCH_LIMIT });
}

/**
 * Ranks passages by meaning and by keywords in one request, and lets Pinecone fuse the two rankings.
 * Meaning counts double: it scored best in `npm run eval-search`.
 */
export async function searchPassages(query: string, topK: number): Promise<PassageMatch[]> {
  const res = await assertOk(
    await request(await documentsUrl('search'), {
      top_k: topK,
      score_by: [
        { alias: 'meaning', type: 'embed', fields: ['chunk_text'], query },
        { alias: 'keywords', type: 'text', fields: ['chunk_text'], query },
      ],
      fusion: { type: 'rrf', include_scores: true, clauses: { meaning: { weight: 2 }, keywords: { weight: 1 } } },
      include_fields: ['*'],
    }),
    'search'
  );
  return ((await res.json()) as { matches: PassageMatch[] }).matches;
}
