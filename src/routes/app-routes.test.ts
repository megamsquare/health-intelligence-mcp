import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { SECRET, query, ingestHealthNews } = vi.hoisted(() => {
  const SECRET = 'made-up-secret-for-tests';
  process.env.SHARED_SECRET = SECRET;
  process.env.TEAM_ALLOWLIST = 'team-user';
  process.env.PINECONE_API_KEY = 'made-up-key-for-tests';
  return { SECRET, query: vi.fn(), ingestHealthNews: vi.fn() };
});

vi.mock('../db/client.js', () => ({ db: { query } }));
vi.mock('../tools/ingest-health-news.js', () => ({ ingestHealthNews, SOURCES: ['WHO'] }));

const { registerAppRoutes } = await import('./app-routes.js');
const { registerTools } = await import('../register/tools.js');

const key = (sub: string) => jwt.sign({ sub, calls_per_day: 1000 }, SECRET);
const ORDINARY = key('ordinary-user');
const TEAM = key('team-user');

let http: Server;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  registerAppRoutes(app, (ctx) => {
    const server = new McpServer({ name: 'test', version: '0' });
    registerTools(server, ctx);
    return server;
  });
  await new Promise<void>((resolve) => {
    http = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

afterAll(() => new Promise((resolve) => http.close(resolve)));

beforeEach(() => {
  query.mockReset().mockResolvedValue({ rows: [{ id: 'article-1' }] });
  ingestHealthNews.mockReset().mockResolvedValue({ ingested: 1, skipped: 0, errors: [] });
});

const post = (token: string | undefined, body: unknown) =>
  fetch(`${base}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

const message = (method: string, params: object, id = 1) => ({ jsonrpc: '2.0', id, method, params });

async function result(token: string, method: string, params: object) {
  const res = await post(token, message(method, params));
  expect(res.status).toBe(200);
  const data = (await res.text()).split('\n').find((line) => line.startsWith('data:'))!;
  return JSON.parse(data.slice(5)).result;
}

const newsCall = { name: 'ingest_health_news', arguments: { sources: ['WHO'] } };
const documentCall = {
  name: 'ingest_document',
  arguments: { content_base64: Buffer.from('Fact sheet\nText.').toString('base64'), filename: 'a.txt' },
};

describe('POST /mcp: array requests', () => {
  it('refuses 20 calls in one request and runs none of them', async () => {
    const calls = Array.from({ length: 20 }, (_, i) => message('tools/call', newsCall, i + 1));
    const res = await post(ORDINARY, calls);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Send one message per request.' },
    });
    expect(ingestHealthNews).not.toHaveBeenCalled();
  });

  it('asks for a key before looking at the array', async () => {
    expect((await post(undefined, [message('tools/call', newsCall)])).status).toBe(401);
  });

  it('still runs and logs a single call', async () => {
    const { content } = await result(ORDINARY, 'tools/call', newsCall);
    expect(JSON.parse(content[0].text)).toMatchObject({ ingested: 1 });
    expect(ingestHealthNews).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('usage_log'), [
      'ordinary-user',
      'tool:ingest_health_news',
    ]);
  });
});

const wroteArticle = () => query.mock.calls.some(([sql]) => sql.includes('INSERT INTO health_articles'));

describe('document upload: team only', () => {
  const listed = async (token: string): Promise<string[]> =>
    (await result(token, 'tools/list', {})).tools.map((tool: { name: string }) => tool.name);

  it('lists ingest_document for the team only, and keeps the open tools for everyone', async () => {
    expect((await listed(ORDINARY)).sort()).toEqual([
      'find_specialists',
      'ingest_health_news',
      'search_health_content',
    ]);
    expect(await listed(TEAM)).toContain('ingest_document');
  });

  it('refuses ingest_document for an ordinary key', async () => {
    expect(await result(ORDINARY, 'tools/call', documentCall)).toEqual({
      isError: true,
      content: [{ type: 'text', text: 'This tool is not available.' }],
    });
    expect(wroteArticle()).toBe(false);
  });

  it('runs ingest_document for a team key', async () => {
    const { content } = await result(TEAM, 'tools/call', documentCall);
    expect(JSON.parse(content[0].text)).toMatchObject({ ingested: true, title: 'Fact sheet' });
    expect(wroteArticle()).toBe(true);
  });

  const upload = (token: string, init: RequestInit) =>
    fetch(`${base}/upload`, { method: 'POST', ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });

  const form = () => {
    const body = new FormData();
    body.append('file', new Blob(['Fact sheet\nText.'], { type: 'text/plain' }), 'a.txt');
    return { body };
  };

  it('refuses /upload for an ordinary key', async () => {
    const res = await upload(ORDINARY, form());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Document upload is limited to the team.' });
    expect(wroteArticle()).toBe(false);
  });

  // multer answers 500 to a multipart body without a boundary, so a 403 shows it never ran.
  it('refuses /upload before reading the file', async () => {
    const broken = { body: 'not a form', headers: { 'Content-Type': 'multipart/form-data' } };
    expect((await upload(ORDINARY, broken)).status).toBe(403);
    expect((await upload(TEAM, broken)).status).toBe(500);
  });

  it('accepts /upload from a team key', async () => {
    const res = await upload(TEAM, form());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ingested: true, title: 'Fact sheet' });
    expect(wroteArticle()).toBe(true);
  });

  it('refuses the team too while TEAM_ALLOWLIST is not set', async () => {
    vi.stubEnv('TEAM_ALLOWLIST', undefined);
    try {
      expect((await upload(TEAM, form())).status).toBe(403);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
