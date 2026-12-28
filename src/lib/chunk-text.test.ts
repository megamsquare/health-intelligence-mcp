import { describe, expect, it } from 'vitest';
import { chunkText } from './chunk-text.js';

describe('chunkText', () => {
  it('starts a passage at each section and names the document and section', () => {
    expect(chunkText('Malaria', 'Spread by mosquitoes.\n## Symptoms\nFever\nChills')).toEqual([
      'Malaria\nSpread by mosquitoes.',
      'Malaria: Symptoms\nFever\nChills',
    ]);
  });

  it('splits a long section between lines, repeating its name and losing nothing', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `Line ${i} ${'x'.repeat(90)}`);
    const chunks = chunkText('T', `## S\n${lines.join('\n')}`);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(c => c.startsWith('T: S\n') && c.length < 1300)).toBe(true);
    expect(chunks.flatMap(c => c.split('\n').slice(1))).toEqual(lines);
  });

  it('splits one very long line at a sentence end', () => {
    const sentence = `${'word '.repeat(50).trim()}. `;
    const chunks = chunkText('T', sentence.repeat(8));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(c => c.endsWith('.'))).toBe(true);
  });

  it('splits a long line that has no spaces', () => {
    expect(chunkText('T', 'x'.repeat(3000)).join('').match(/x/g)).toHaveLength(3000);
  });

  it('uses the title alone when there is no text', () => {
    expect(chunkText('WHO headline', '')).toEqual(['WHO headline']);
  });
});
