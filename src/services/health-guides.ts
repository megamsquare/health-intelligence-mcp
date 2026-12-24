import { pageText, stripHtml } from '../lib/html-text.js';
import type { HealthArticle } from './health-feeds.js';

// Only publishers whose licence allows reuse of the full page: CDC (US public
// domain) and the NHS website (Open Government Licence v3.0, attribution required).
// WHO pages are non-commercial (CC BY-NC-SA 3.0 IGO), so WHO stays headline-and-link only.
const GUIDES: Record<'CDC' | 'NHS', string[]> = {
  CDC: [
    'malaria/about', 'malaria/prevention', 'malaria/symptoms', 'typhoid-fever/about', 'cholera/about',
    'lassa-fever/about', 'yellow-fever/about', 'meningococcal/about', 'measles/about', 'ebola/about',
    'dengue/about', 'hiv/about', 'tb/about', 'hepatitis-b/about', 'sickle-cell/about',
    'high-blood-pressure/about', 'diabetes/about', 'stroke/signs-symptoms', 'heart-disease/about',
    'polio/about', 'rabies/about', 'cervical-cancer/about',
  ].map(path => `https://www.cdc.gov/${path}/index.html`),
  NHS: [
    'conditions/malaria', 'conditions/typhoid-fever', 'conditions/cholera', 'conditions/high-blood-pressure',
    'conditions/type-2-diabetes/what-is-type-2-diabetes', 'conditions/type-2-diabetes/symptoms', 'conditions/sickle-cell-disease', 'conditions/hiv-and-aids',
    'conditions/tuberculosis-tb', 'conditions/hepatitis-b', 'conditions/asthma', 'conditions/stroke/symptoms', 'conditions/stroke/causes',
    'conditions/heart-attack', 'conditions/meningitis', 'conditions/measles', 'conditions/pneumonia',
    'conditions/pre-eclampsia', 'conditions/iron-deficiency-anaemia', 'conditions/dehydration',
    'conditions/chickenpox', 'conditions/stomach-ulcer', 'conditions/fibroids',
    'conditions/urinary-tract-infections-utis', 'conditions/food-poisoning', 'conditions/anaphylaxis',
    'conditions/breast-cancer-in-women/symptoms-of-breast-cancer-in-women', 'conditions/cervical-cancer/symptoms', 'conditions/prostate-cancer/symptoms',
    'conditions/kidney-disease', 'symptoms/diarrhoea-and-vomiting', 'symptoms/fever-in-adults',
    'symptoms/fever-in-children', 'mental-health/conditions/depression-in-adults/symptoms',
  ].map(path => `https://www.nhs.uk/${path}/`),
};

const CONCURRENT_REQUESTS = 4;

// Patients never see drug names or doses, so sections about treatment are left out.
const SKIPPED_HEADING = /treat|medic(?:ine|ation)|drug|dose|antibiotic|tablet|^resources$|email updates/i;

function withoutSkippedSections(text: string): string {
  return text
    .split(/\n(?=## )/)
    .filter(section => !(section.startsWith('## ') && SKIPPED_HEADING.test(section.slice(3).split('\n')[0])))
    .join('\n');
}

// Dates come as "29 July 2025", "Nov. 30, 2026" or "Sept. 5, 2025"; Date only knows three-letter or full months.
function parseReviewDate(raw: string | undefined): Date | null {
  return raw ? new Date(`${raw.replace(/([A-Z][a-z]{2})[a-z]*\.?/, '$1')} UTC`) : null;
}

export function parseGuide(html: string, source: string, url: string): HealthArticle {
  const title = stripHtml(/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? '');
  const text = pageText(html);

  // CDC puts the audience, languages and review date before its first section.
  const start = source === 'CDC' ? Math.max(text.indexOf('## '), 0) : 0;
  const reviewed =
    source === 'CDC'
      ? /[A-Z][a-z]+\.? \d{1,2}, \d{4}/.exec(text.slice(0, start))?.[0]
      : /Page last reviewed:\s*(\d{1,2} \w+ \d{4})/.exec(text)?.[1];
  const body = text
    .slice(start)
    .split(/\n(?:Page last reviewed:|Content Source|(?:[^\n]*\d{4}\n)?Sources (?:and|Print))/)[0]
    .replace(/^Keep Reading.*$/gim, '')
    .trim();
  if (!title || !body) throw new Error(`No readable content at ${url}`);

  return {
    source,
    external_id: url,
    title,
    summary: withoutSkippedSections(body),
    url,
    published_at: parseReviewDate(reviewed),
    tags: ['guide'],
  };
}

export async function fetchHealthGuides(): Promise<{ guides: HealthArticle[]; errors: string[] }> {
  const queue = Object.entries(GUIDES).flatMap(([source, urls]) => urls.map(url => ({ source, url })));
  const guides: HealthArticle[] = [];
  const errors: string[] = [];

  const worker = async () => {
    for (let page = queue.shift(); page; page = queue.shift()) {
      try {
        const res = await fetch(page.url, { signal: AbortSignal.timeout(15_000) });
        if (!res.ok) throw new Error(`${page.url} returned ${res.status}`);
        guides.push(parseGuide(await res.text(), page.source, page.url));
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENT_REQUESTS }, worker));

  return { guides, errors };
}
