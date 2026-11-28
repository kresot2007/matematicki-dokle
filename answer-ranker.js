'use strict';

// Wikipedia identifies candidate pages and supplies page-view counts. OpenAI is
// only used to decide whether one of those real pages answers the question.
// Keep OPENAI_API_KEY on the server (for example, in Render Environment).
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const WIKI_VIEWS = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user';
const cache = new Map();
const CACHE_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 7000;

const normalize = value => String(value || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function getJson(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'MatematickiDokle/1.0 (classroom quiz; contact administrator)' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Upstream request failed (${response.status})`);
  return response.json();
}

async function findWikipediaPages(answer) {
  const url = new URL(WIKI_API);
  url.search = new URLSearchParams({
    action: 'query', list: 'search', srsearch: answer, srlimit: '5',
    srprop: 'snippet', format: 'json', origin: '*',
  });
  const data = await getJson(url);
  return (data.query?.search || []).map(page => ({
    title: page.title,
    snippet: String(page.snippet || '').replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&'),
  }));
}

async function selectRelevantPage(question, answer, pages) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    // Free fallback: only accept an exact page-title match; do not guess based
    // on a fuzzy search result when semantic validation is unavailable.
    const exact = pages.find(page => normalize(page.title) === normalize(answer));
    return exact ? { title: exact.title, confidence: 1 } : null;
  }

  const response = await fetch(OPENAI_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'Procjenjuješ odgovore u hrvatskoj matematičkoj kviz-igri. Odaberi samo jednu stranicu iz priloženog popisa koja odgovara odgovoru i pitanju. Za pitanje o matematičaru prihvati samo stvarnu osobu koja je matematičar. Ako nema odgovarajuće stranice ili odgovor nije valjan, vrati valid:false. Nemoj izmišljati osobe ni činjenice. Vrati isključivo JSON oblika {"valid":boolean,"title":string|null,"confidence":number}.',
        },
        {
          role: 'user',
          content: JSON.stringify({ question, answer, wikipediaCandidates: pages }),
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`OpenAI request failed (${response.status})`);
  const payload = await response.json();
  const result = JSON.parse(payload.choices?.[0]?.message?.content || '{}');
  if (result.valid !== true || typeof result.title !== 'string' || Number(result.confidence) < 0.7) return null;
  // The model must select an actual Wikipedia search result, not make up a page.
  const selected = pages.find(page => page.title === result.title);
  return selected ? { title: selected.title, confidence: Number(result.confidence) } : null;
}

function dateStamp(date) {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

async function getMonthlyViews(title) {
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 30);
  const article = encodeURIComponent(title.replace(/ /g, '_'));
  const url = `${WIKI_VIEWS}/${article}/daily/${dateStamp(start)}/${dateStamp(end)}`;
  const data = await getJson(url);
  return (data.items || []).reduce((sum, item) => sum + (Number(item.views) || 0), 0);
}

// Existing scoring has seven tiers (0..6); higher tier means a rarer answer
// and more years. These thresholds can be tuned after observing real games.
function tierFromViews(monthlyViews) {
  if (monthlyViews >= 50000) return 0;
  if (monthlyViews >= 10000) return 1;
  if (monthlyViews >= 2000) return 2;
  if (monthlyViews >= 500) return 3;
  if (monthlyViews >= 100) return 4;
  if (monthlyViews >= 20) return 5;
  return 6;
}

async function evaluateAnswer(question, answer) {
  const text = String(answer || '').trim().slice(0, 80);
  if (!text) return { valid: false, reason: 'empty' };
  const key = `${normalize(question)}|${normalize(text)}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;

  try {
    const pages = await findWikipediaPages(text);
    if (!pages.length) return { valid: false, reason: 'not-found' };
    const selected = await selectRelevantPage(question, text, pages);
    if (!selected) return { valid: false, reason: 'not-a-matching-person-or-page' };
    const monthlyViews = await getMonthlyViews(selected.title);
    const value = {
      valid: true,
      canonical: selected.title,
      monthlyViews,
      tier: tierFromViews(monthlyViews),
      source: 'wikipedia-pageviews',
    };
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch (error) {
    // Fail closed rather than awarding points based on a guessed AI result.
    return { valid: false, reason: 'validation-unavailable' };
  }
}

module.exports = { evaluateAnswer, tierFromViews };
