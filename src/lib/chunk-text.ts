// About 300 tokens: small enough that a passage answers one thing, well under the embedding model's limit.
const MAX_CHARS = 1200;

function splitLong(line: string): string[] {
  if (line.length <= MAX_CHARS) return [line];
  const pieces: string[] = [];
  let rest = line;
  while (rest.length > MAX_CHARS) {
    const window = rest.slice(0, MAX_CHARS);
    const sentenceEnd = window.lastIndexOf('. ') + 1;
    const cut = sentenceEnd || window.lastIndexOf(' ') || MAX_CHARS;
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return rest ? [...pieces, rest] : pieces;
}

/**
 * Splits text into passages on section and line boundaries. Every passage starts
 * with the document title and its "## Section", so it still makes sense when it
 * is quoted on its own.
 */
export function chunkText(title: string, text: string): string[] {
  const chunks: string[] = [];
  let heading = '';
  let lines: string[] = [];

  const flush = () => {
    if (lines.length) chunks.push([heading ? `${title}: ${heading}` : title, ...lines].join('\n'));
    lines = [];
  };

  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    if (line.startsWith('## ')) {
      flush();
      heading = line.slice(3);
      continue;
    }
    for (const piece of splitLong(line)) {
      if (lines.join('\n').length + piece.length > MAX_CHARS) flush();
      lines.push(piece);
    }
  }
  flush();

  return chunks.length ? chunks : [title];
}
