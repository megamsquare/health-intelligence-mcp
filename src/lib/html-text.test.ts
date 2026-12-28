import { describe, expect, it } from 'vitest';
import { decodeEntities, pageText, stripHtml } from './html-text.js';

describe('decodeEntities', () => {
  it('decodes named and numeric entities once', () => {
    expect(decodeEntities('a&amp;b &#8217; &#x2019; &#160;x &amp;lt;')).toBe('a&b ’ ’  x &lt;');
  });

  it('leaves unknown entities alone', () => {
    expect(decodeEntities('&unknown; &#99999999;')).toBe('&unknown; &#99999999;');
  });
});

describe('stripHtml', () => {
  it('removes tags that arrive entity-encoded', () => {
    expect(stripHtml('&lt;p&gt;Researchers have&amp;nbsp;detected it&lt;/p&gt;')).toBe('Researchers have detected it');
  });

  it('keeps a less-than sign that is not a tag', () => {
    expect(stripHtml('<p>oxygen &lt; 92%</p>')).toBe('oxygen < 92%');
  });
});

describe('pageText', () => {
  it('keeps headings and one line per paragraph or list item, and drops page furniture', () => {
    const html = `<nav>menu</nav><main><h1>Cholera</h1><!-- note --><p>Spread by <b>water</b>.</p>
      <h2 id="s">Symptoms</h2><ul><li>Diarrhoea</li><li>Vomiting</li></ul>
      <aside>related</aside><script>track()</script></main><footer>foot</footer>`;
    expect(pageText(html)).toBe('Spread by water .\n## Symptoms\nDiarrhoea\nVomiting');
  });

  it('returns nothing for a page without main content', () => {
    expect(pageText('<body><p>500</p></body>')).toBe('');
  });
});
