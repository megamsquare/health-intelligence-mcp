import { describe, expect, it } from 'vitest';
import { parseGuide } from './health-guides.js';

describe('parseGuide', () => {
  it('reads an NHS page with its review date', () => {
    const guide = parseGuide(
      '<main><h1>Malaria</h1><p>Spread by mosquitoes.</p><h2>Symptoms</h2><p>Fever</p><p>Page last reviewed: 29 July 2025</p></main>',
      'NHS',
      'https://www.nhs.uk/conditions/malaria/'
    );
    expect(guide).toMatchObject({
      source: 'NHS',
      title: 'Malaria',
      summary: 'Spread by mosquitoes.\n## Symptoms\nFever',
      url: 'https://www.nhs.uk/conditions/malaria/',
      published_at: new Date('2025-07-29T00:00:00Z'),
    });
  });

  it('reads a CDC page without its opening and closing page information', () => {
    const guide = parseGuide(
      `<main><h1>About Rabies</h1><p>For Everyone</p><p>Sept. 5, 2026</p><p>Español</p><h2>Key points</h2><p>Deadly.</p>
       <p>Keep Reading: More</p><p>Sept. 5, 2026</p><p>Sources Print Share</p><p>Facebook</p></main>`,
      'CDC',
      'https://www.cdc.gov/rabies/about/index.html'
    );
    expect(guide.summary).toBe('## Key points\nDeadly.');
    expect(guide.published_at).toEqual(new Date('2026-09-05T00:00:00Z'));
  });

  it('leaves out sections about treatment and medicines', () => {
    const guide = parseGuide(
      '<main><h1>X</h1><p>Intro</p><h2>Treatment for X</h2><p>300mg of something</p><h2>Causes</h2><p>Germs</p></main>',
      'NHS',
      'https://www.nhs.uk/x/'
    );
    expect(guide.summary).toBe('Intro\n## Causes\nGerms');
  });

  it('refuses a page with no readable content', () => {
    expect(() => parseGuide('<body>500</body>', 'NHS', 'https://www.nhs.uk/x/')).toThrow('No readable content');
  });
});
