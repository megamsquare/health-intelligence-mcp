// Pinecone Documents API over REST. Pinecone embeds both the stored passages and
// the queries (integrated embedding), so no vectors are handled here.
const API_VERSION = '2026-10';
const INDEX_NAME = 'health-content';
const NAMESPACE = 'articles';
const EMBEDDED_UPSERT_LIMIT = 96;

export interface PassageDocument {
  _id: string;
  chunk_text: string;
  chunk_number: number;
  source: string;
  title: string;
  url: string;
  published_at?: string;
  tags: string[];
}

export type PassageMatch = PassageDocument & { _score: number };

export function pineconeEnabled(): boolean {
  return Boolean(process.env.PINECONE_API_KEY);
}

async function request(url: string, body?: unknown): Promise<Response> {
  return fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Api-Key': process.env.PINECONE_API_KEY ?? '',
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

async function documentsUrl(operation: 'upsert' | 'search' | 'delete'): Promise<string> {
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
        schema: { fields: { chunk_text: { type: 'string', embed: { model: 'llama-text-embed-v2' } } } },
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

export async function searchPassages(query: string, topK: number): Promise<PassageMatch[]> {
  const res = await assertOk(
    await request(await documentsUrl('search'), {
      top_k: topK,
      score_by: [{ type: 'embed', fields: ['chunk_text'], query }],
      include_fields: ['*'],
    }),
    'search'
  );
  return ((await res.json()) as { matches: PassageMatch[] }).matches;
}
