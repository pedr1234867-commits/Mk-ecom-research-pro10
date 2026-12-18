/**
 * Diagnostic probe for the key-free Etsy discovery path.
 *
 * Runs every candidate public surface with a browser-like request and reports, per surface:
 *   HTTP status, bytes, how many REAL etsy.com/listing URLs were found, and a couple of samples.
 * It never fabricates anything and never touches provider secrets — it only answers the question
 * "which free sources actually work from this deployment region right now?".
 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const LISTING_RE = /etsy\.com(?:%2f|\\?\/|\/)(?:[a-z]{2}(?:%2f|\/))?listing(?:%2f|\/)(\d{6,20})/gi;

function countListings(text = '') {
  const ids = new Set();
  let m;
  LISTING_RE.lastIndex = 0;
  while ((m = LISTING_RE.exec(String(text)))) ids.add(m[1]);
  return { count: ids.size, ids: [...ids].slice(0, 5) };
}

async function hit(url, { method = 'GET', body = null, headers = {}, timeoutMs = 9000, accept } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      body,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        Accept: accept || 'text/html,application/xhtml+xml,application/xml,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...headers,
      },
    });
    const text = await res.text();
    const { count, ids } = countListings(text);
    return { status: res.status, bytes: text.length, listings: count, sampleIds: ids };
  } catch (err) {
    return { status: 0, bytes: 0, listings: 0, sampleIds: [], error: err?.name === 'AbortError' ? 'timeout' : err?.message };
  } finally {
    clearTimeout(timer);
  }
}

async function excerptAround(src, name) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(src.url, {
      method: src.method || 'GET',
      body: src.body || null,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        Accept: src.accept || 'text/html',
        'Accept-Language': 'en-US,en;q=0.9',
        ...(src.body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(src.headers || {}),
      },
    });
    const text = await res.text();
    clearTimeout(timer);
    const anchorMatch = /<a\s[^>]*href="[^"]*etsy[^"]*"[^>]*>/i.exec(text);
    const windows = [];
    const seen = new Set();
    const idRe = /etsy\.com(?:%2f|\/)listing(?:%2f|\/)(\d{6,20})/gi;
    let idm;
    while ((idm = idRe.exec(text)) && windows.length < 3) {
      if (seen.has(idm[1])) continue;
      seen.add(idm[1]);
      windows.push({
        id: idm[1],
        around: text.slice(Math.max(0, idm.index - 500), idm.index + 700).replace(/\s+/g, ' '),
      });
    }
    const ratingContexts = [];
    const rRe = /(?:reviews?\s*[:\"]|reviewCount|ratingValue|"rating")/gi;
    let rm;
    const seenR = new Set();
    while ((rm = rRe.exec(text)) && ratingContexts.length < 5) {
      const snippet = text.slice(Math.max(0, rm.index - 160), rm.index + 220).replace(/\s+/g, ' ');
      const key = snippet.slice(0, 40);
      if (seenR.has(key)) continue;
      seenR.add(key);
      ratingContexts.push(snippet);
    }
    return {
      ratingContexts,
      anchorHrefsWithEtsy: (text.match(/<a\s[^>]*href="[^"]*etsy[^"]*"/gi) || []).length,
      etsyMentions: (text.match(/etsy\.com/g) || []).length,
      anchorExcerpt: anchorMatch ? text.slice(Math.max(0, anchorMatch.index - 300), anchorMatch.index + 900).replace(/\s+/g, ' ') : null,
      windows,
    };
  } catch (err) {
    return { error: err?.message || 'excerpt failed' };
  }
}

export async function probeEtsyFreeSources(keyword = 'printable wall art', { excerpts = false } = {}) {
  const kw = String(keyword || '').trim() || 'printable wall art';
  const enc = encodeURIComponent(kw);
  const scoped = encodeURIComponent(`site:etsy.com/listing ${kw}`);
  const etsy = encodeURIComponent(`https://www.etsy.com/search?q=${enc}`);

  const sources = [
    { name: 'brave-shopping', url: `https://search.brave.com/search?q=${encodeURIComponent(kw)}&source=shopping` },
    { name: 'brave-listing-lookup', url: `https://search.brave.com/search?q=${encodeURIComponent('https://www.etsy.com/listing/668560257')}&source=web` },
    { name: 'brave-images', url: `https://search.brave.com/search?q=${scoped}&source=images` },
    { name: 'bing-rss', url: `https://www.bing.com/search?q=${scoped}&format=rss&count=50&mkt=en-US&setlang=en-US` },
    { name: 'bing-rss-consent', url: `https://www.bing.com/search?q=${scoped}&format=rss&count=50&cc=us`, headers: { Cookie: 'SRCHHPGUSR=SRCHLANG=en; _EDGE_S=mkt=en-us' } },
    { name: 'bing-html', url: `https://www.bing.com/search?q=${scoped}&count=30&mkt=en-US&setlang=en-US` },
    { name: 'bing-html-plain', url: `https://www.bing.com/search?q=${encodeURIComponent(`etsy ${kw}`)}&count=30&mkt=en-US` },
    { name: 'duckduckgo-html', url: `https://html.duckduckgo.com/html/?q=${scoped}` },
    { name: 'duckduckgo-lite', url: `https://lite.duckduckgo.com/lite/?q=${scoped}` },
    { name: 'duckduckgo-html-post', url: 'https://html.duckduckgo.com/html/', method: 'POST', body: `q=${scoped}&kl=us-en`, headers: { Referer: 'https://html.duckduckgo.com/' } },
    { name: 'yep', url: `https://api.yep.com/fs/2/search?client=web&gl=US&limit=30&no_correct=false&q=${scoped}&safeSearch=off&type=web`, accept: 'application/json' },
    { name: 'mojeek', url: `https://www.mojeek.com/search?q=${scoped}` },
    { name: 'qwant-lite', url: `https://lite.qwant.com/?q=${scoped}&t=web` },
    { name: 'ecosia', url: `https://www.ecosia.org/search?q=${encodeURIComponent(`etsy ${kw} listing`)}` },
    { name: 'brave-search', url: `https://search.brave.com/search?q=${scoped}&source=web` },
    { name: 'startpage', url: `https://www.startpage.com/sp/search?query=${encodeURIComponent(`site:etsy.com ${kw}`)}` },
    { name: 'yahoo', url: `https://search.yahoo.com/search?p=${scoped}` },
    { name: 'searx-be', url: `https://searx.be/search?q=${scoped}` },
    { name: 'marginalia', url: `https://search.marginalia.nu/search?query=${scoped}` },
    { name: 'etsy-direct', url: `https://www.etsy.com/search?q=${enc}` },
    { name: 'etsy-autocomplete', url: `https://www.etsy.com/suggestions_ajax.php?search_query=${enc}&search_type=all`, headers: { Referer: 'https://www.etsy.com/' }, accept: 'application/json' },
    { name: 'etsy-mobile-search', url: `https://www.etsy.com/api/v3/ajax/public/search-listings?query=${enc}`, accept: 'application/json' },
    { name: 'allorigins-etsy', url: `https://api.allorigins.win/raw?url=${etsy}` },
    { name: 'corsproxy-etsy', url: `https://corsproxy.io/?url=${etsy}` },
    { name: 'jina-etsy', url: `https://r.jina.ai/https://www.etsy.com/search?q=${enc}` },
    { name: 'google-web', url: `https://www.google.com/search?q=${scoped}&num=30` },
    { name: 'google-shopping', url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(`${kw} etsy`)}` },
  ];

  const results = await Promise.all(
    sources.map(async (src) => {
      const out = await hit(src.url, src);
      const row = { name: src.name, ...out };
      // Optional: raw context around the first real listing URL, so the parser can be built
      // against the actual markup instead of a guess. No secrets are involved.
      if (excerpts && out.listings > 0) {
        row.excerpt = await excerptAround(src, src.name);
      }
      delete row.sampleIds;
      return row;
    })
  );
  results.sort((a, b) => b.listings - a.listings || a.name.localeCompare(b.name));
  return {
    ok: true,
    keyword: kw,
    working: results.filter((r) => r.listings > 0).map((r) => r.name),
    results,
    probedAt: new Date().toISOString(),
  };
}
