import { afterEach, expect, it, vi } from 'vitest';
import { parseAbstracts, searchPubMed } from './pubmed.js';

afterEach(() => vi.unstubAllGlobals());

it('reads plain and labelled abstracts by id and skips articles without one', () => {
  const xml = `<PubmedArticleSet>
    <PubmedArticle><PMID Version="1">1</PMID><Abstract><AbstractText>Bed nets <i>work</i> &amp; last.</AbstractText></Abstract></PubmedArticle>
    <PubmedArticle><PMID Version="1">2</PMID><ArticleTitle>No abstract</ArticleTitle></PubmedArticle>
    <PubmedArticle><PMID Version="1">3</PMID><Abstract><AbstractText Label="METHODS">Trial.</AbstractText><AbstractText Label="RESULTS">Fewer cases.</AbstractText></Abstract></PubmedArticle>
  </PubmedArticleSet>`;
  expect([...parseAbstracts(xml)]).toEqual([
    ['1', 'Bed nets work & last.'],
    ['3', 'METHODS: Trial.\nRESULTS: Fewer cases.'],
  ]);
});

it('leaves out studies named after a medicine, and abstracts that mention one', async () => {
  const abstract = (id: number, text: string) =>
    `<PubmedArticle><PMID>${id}</PMID><Abstract><AbstractText>${text}</AbstractText></Abstract></PubmedArticle>`;
  const replies: Record<string, unknown> = {
    esearch: { esearchresult: { idlist: ['1', '2', '3'] } },
    esummary: { result: { 1: { title: 'Bed nets' }, 2: { title: 'Artesunate trial' }, 3: { title: 'Malaria care' } } },
    efetch: abstract(1, 'Fewer cases.') + abstract(2, 'Fewer deaths.') + abstract(3, 'Quinine was used.'),
  };
  vi.stubGlobal('fetch', async (url: string) => {
    const reply = replies[/(\w+)\.fcgi/.exec(url)![1]];
    return new Response(typeof reply === 'string' ? reply : JSON.stringify(reply));
  });

  const articles = await searchPubMed('malaria');
  expect(articles.map(a => [a.title, a.summary])).toEqual([['Bed nets', 'Fewer cases.'], ['Malaria care', null]]);
});
