import { expect, it } from 'vitest';
import { parseAbstracts } from './pubmed.js';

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
