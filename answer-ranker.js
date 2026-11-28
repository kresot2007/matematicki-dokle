'use strict';

// Besplatna provjera odgovora pomoću hrvatske Wikipedije i mjesečnih pregleda.
// Aplikacija ne koristi OpenAI ni API ključ.
const WIKI_API = 'https://hr.wikipedia.org/w/api.php';
const WIKI_VIEWS = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/hr.wikipedia/all-access/user';
const cache = new Map();
const CACHE_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 7000;

const normalize = value => String(value || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function getJson(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'MatematickiDokle/1.0 (educational quiz)' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Wikipedia request failed (${response.status})`);
  return response.json();
}

async function findWikipediaPages(answer) {
  const url = new URL(WIKI_API);
  url.search = new URLSearchParams({
    action: 'query',
    list: 'search',
    srsearch: answer,
    srlimit: '8',
    srprop: 'snippet',
    format: 'json',
    origin: '*',
  });
  const data = await getJson(url);
  return (data.query?.search || []).map(page => ({
    title: String(page.title || ''),
    snippet: String(page.snippet || '').replace(/<[^>]*>/g, ' '),
  }));
}

function findMatchingPage(answer, pages) {
  const nAnswer = normalize(answer);
  if (!nAnswer) return null;

  const exact = pages.find(page => normalize(page.title) === nAnswer);
  if (exact) return exact;

  // Accept common variants such as “Gauss” for “Carl Friedrich Gauss",
  // but only when the supplied name is part of the Wikipedia title.
  const contained = pages.find(page => {
    const nTitle = normalize(page.title);
    return nTitle && (
      nTitle.startsWith(`${nAnswer} `) ||
      nTitle.endsWith(` ${nAnswer}`) ||
      nTitle.includes(` ${nAnswer} `)
    ) && !/(preusmjeravanje|razdvojba)/i.test(page.title);
  });
  return contained || null;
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

// Postojeće kategorije u igri imaju sedam razina (0–6).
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

    const selected = findMatchingPage(text, pages);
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
    return { valid: false, reason: 'validation-unavailable' };
  }
}

module.exports = { evaluateAnswer, tierFromViews };
