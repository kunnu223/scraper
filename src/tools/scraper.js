// ─────────────────────────────────────────────────────────────
// SCRAPER TOOL v2.1 — FAST + 100K FOLLOWER FILTER
//
// Fixed: Previous version made 1450 requests (1 hour run).
// Now: ~120 requests (~5 minutes).
//
// Platforms: LinkedIn, Naukri (HTML), Indeed India
// Follower filter: Scrapes LinkedIn company pages for follower count
// ─────────────────────────────────────────────────────────────

import axios from 'axios';
import * as cheerio from 'cheerio';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = path.join(__dirname, '../../data/company-cache.json');

const TIMEOUT = 8000;

// ── 5 keyword variants (not 10 — faster, still covers everything) ──
export const KEYWORD_VARIANTS = [
  'MERN Stack Developer',
  'React Developer',
  'Full Stack Developer',
  'Node.js Developer',
  'Next.js Developer',
];

export const LOCATIONS = ['Pune', 'Mumbai', 'Ahmedabad', 'Remote', 'Bangalore', 'Hyderabad'];
export const NAUKRI_LOCATIONS = ['pune', 'mumbai', 'ahmedabad', 'bangalore', 'hyderabad'];

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Connection': 'keep-alive',
};

function normalize(raw, source) {
  return {
    id: `${source}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    source,
    title: raw.title?.trim() || 'Unknown',
    company: raw.company?.trim() || 'Unknown',
    location: raw.location?.trim() || 'Remote',
    url: raw.url || null,
    description: raw.description || '',
    salary: raw.salary || null,
    postedAt: raw.postedAt || new Date().toISOString(),
    score: null, scoreReason: null,
    highlightProjects: [], redFlags: [], suggestedAngle: null,
    applied: false, appliedAt: null,
    bounced: false, skipped: false, manuallyApproved: false,
    scrapedAt: new Date().toISOString(),
  };
}

// ═══════════════════════════════════════════════════════════
// LINKEDIN SCRAPER
// 5 keywords × 6 locations × 3 pages = 90 requests (~3 min)
// ═══════════════════════════════════════════════════════════

export async function scrapeLinkedIn(keywords, locations = LOCATIONS) {
  const jobs = [];
  const MAX_PAGES = 3;

  for (const location of locations) {
    for (let page = 0; page < MAX_PAGES; page++) {
      try {
        const start = page * 25;
        const geoParam = location.toLowerCase() === 'remote' ? '&f_WT=2' : '&geoId=102713980';
        const url = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}${geoParam}&f_TPR=r604800&sortBy=DD&start=${start}`;

        console.log(`    → LI: "${keywords}" • ${location} • p${page + 1}`);
        const { data } = await axios.get(url, { headers: HEADERS, timeout: TIMEOUT }).catch(() => ({ data: '' }));
        if (!data) { console.log(`      ⏭ No response`); break; }

        const $ = cheerio.load(data);
        const jobCards = $('div.job-search-card, li.jobs-search-results__list-item').toArray();
        if (jobCards.length === 0) { console.log(`      ⏭ No results`); break; }

        for (const el of jobCards) {
          const title = $(el).find('h3.base-search-card__title, a.job-card-list__title').text().trim();
          const company = $(el).find('h4.base-search-card__subtitle, a.job-card-container__company-name').text().trim();
          const loc = $(el).find('span.job-search-card__location, li.job-card-container__metadata-item').first().text().trim();
          const href = $(el).find('a.base-card__full-link, a.job-card-list__title').attr('href');

          if (title && company && href) {
            jobs.push(normalize({ title, company, location: loc || location, url: href.split('?')[0] }, 'linkedin'));
          }
        }

        console.log(`      ✓ ${jobCards.length} jobs`);
        await sleep(1200);
      } catch (err) {
        console.warn(`      ✗ ${err.message}`);
        if (err.response?.status === 429) break;
      }
    }
  }
  return jobs;
}

// ═══════════════════════════════════════════════════════════
// NAUKRI SCRAPER (HTML — not API)
// 5 keywords × 5 locations × 2 pages = 50 requests (~2 min)
// ═══════════════════════════════════════════════════════════

export async function scrapeNaukri(keywords, locations = NAUKRI_LOCATIONS) {
  const jobs = [];
  const slug = keywords.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, '-');

  for (const location of locations) {
    for (let page = 1; page <= 2; page++) {
      try {
        const pageSuffix = page > 1 ? `-${page}` : '';
        const url = `https://www.naukri.com/${slug}-jobs-in-${location}${pageSuffix}?jobAge=7`;

        console.log(`    → NK: "${keywords}" • ${location} • p${page}`);
        const { data } = await axios.get(url, {
          headers: { ...HEADERS, 'Referer': 'https://www.naukri.com/' },
          timeout: TIMEOUT,
        }).catch(() => ({ data: '' }));
        if (!data) continue;

        const $ = cheerio.load(data);
        let found = 0;

        // Parse LD+JSON job data
        $('script[type="application/ld+json"]').each((_, script) => {
          try {
            const json = JSON.parse($(script).html());
            const items = Array.isArray(json) ? json : (json['@type'] === 'JobPosting' ? [json] : []);
            for (const item of items) {
              if (item['@type'] === 'JobPosting') {
                jobs.push(normalize({
                  title: item.title,
                  company: item.hiringOrganization?.name || 'Unknown',
                  location: item.jobLocation?.[0]?.address?.addressLocality || location,
                  url: item.url || '',
                  description: item.description ? cheerio.load(item.description).text().trim().slice(0, 500) : '',
                  salary: item.baseSalary?.value ? `${item.baseSalary.value.minValue}-${item.baseSalary.value.maxValue}` : null,
                  postedAt: item.datePosted || null,
                }, 'naukri'));
                found++;
              }
            }
          } catch (_) {}
        });

        if (found === 0) break;
        console.log(`      ✓ ${found} jobs`);
        await sleep(1500);
      } catch (err) {
        console.warn(`      ✗ ${err.message}`);
      }
    }
  }
  return jobs;
}

// ═══════════════════════════════════════════════════════════
// INDEED INDIA SCRAPER
// 5 keywords × 4 locations × 2 pages = 40 requests (~1.5 min)
// ═══════════════════════════════════════════════════════════

export async function scrapeIndeed(keywords, locations = ['Pune', 'Mumbai', 'Ahmedabad', 'Remote']) {
  const jobs = [];

  for (const location of locations) {
    for (let page = 0; page < 2; page++) {
      try {
        const url = `https://in.indeed.com/jobs?q=${encodeURIComponent(keywords)}&l=${encodeURIComponent(location)}&fromage=7&sort=date&start=${page * 10}`;

        console.log(`    → IN: "${keywords}" • ${location} • p${page + 1}`);
        const { data } = await axios.get(url, {
          headers: { ...HEADERS, 'Referer': 'https://in.indeed.com/' },
          timeout: TIMEOUT,
        }).catch(() => ({ data: '' }));
        if (!data) continue;

        const $ = cheerio.load(data);
        let found = 0;

        // LD+JSON
        $('script[type="application/ld+json"]').each((_, script) => {
          try {
            const json = JSON.parse($(script).html());
            const items = json?.itemListElement || (Array.isArray(json) ? json : []);
            for (const wrapper of items) {
              const item = wrapper?.item || wrapper;
              if (item?.title) {
                jobs.push(normalize({
                  title: item.title,
                  company: item.hiringOrganization?.name || 'Unknown',
                  location: item.jobLocation?.address?.addressLocality || location,
                  url: item.url || '',
                  description: item.description ? cheerio.load(item.description).text().trim().slice(0, 500) : '',
                  postedAt: item.datePosted || null,
                }, 'indeed'));
                found++;
              }
            }
          } catch (_) {}
        });

        // HTML fallback
        if (found === 0) {
          $('div.job_seen_beacon, td.resultContent').each((_, el) => {
            const title = $(el).find('h2.jobTitle a, a.jcs-JobTitle').first().text().trim();
            const company = $(el).find('span.css-63koeb, span.companyName, [data-testid="company-name"]').first().text().trim();
            const href = $(el).find('h2.jobTitle a, a.jcs-JobTitle').first().attr('href');
            if (title) {
              jobs.push(normalize({
                title, company: company || 'Unknown', location,
                url: href ? (href.startsWith('http') ? href : `https://in.indeed.com${href}`) : '',
              }, 'indeed'));
              found++;
            }
          });
        }

        if (found === 0) break;
        console.log(`      ✓ ${found} jobs`);
        await sleep(1500);
      } catch (err) {
        console.warn(`      ✗ ${err.message}`);
      }
    }
  }
  return jobs;
}

// ═══════════════════════════════════════════════════════════
// COMPANY FOLLOWER COUNT — LinkedIn Company Page Scraper
//
// Scrapes linkedin.com/company/{slug}/ to get follower count.
// Caches results in data/company-cache.json so we only
// scrape each company ONCE across all runs.
//
// Filter: Only keep companies with 1 Lakh+ (100K+) followers.
// ═══════════════════════════════════════════════════════════

function loadCompanyCache() {
  try {
    if (fs.existsSync(CACHE_PATH)) {
      return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf-8'));
    }
  } catch (_) {}
  return {};
}

function saveCompanyCache(cache) {
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));
}

function companyToSlug(name) {
  return name.toLowerCase()
    .replace(/\./g, '-')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function parseFollowerCount(text) {
  // "1,234,567 followers" → 1234567
  // "50K followers" → 50000
  // "1M followers" → 1000000
  if (!text) return 0;
  const cleaned = text.toLowerCase().replace(/,/g, '').trim();

  const mMatch = cleaned.match(/([\d.]+)\s*m/);
  if (mMatch) return Math.floor(parseFloat(mMatch[1]) * 1000000);

  const kMatch = cleaned.match(/([\d.]+)\s*k/);
  if (kMatch) return Math.floor(parseFloat(kMatch[1]) * 1000);

  const numMatch = cleaned.match(/([\d]+)/);
  if (numMatch) return parseInt(numMatch[1]);

  return 0;
}

export async function getCompanyFollowers(companyName) {
  const cache = loadCompanyCache();
  const key = companyName.toLowerCase().trim();

  // Return cached result
  if (cache[key] !== undefined) {
    return cache[key];
  }

  const slug = companyToSlug(companyName);
  try {
    const url = `https://www.linkedin.com/company/${slug}/`;
    const { data } = await axios.get(url, { headers: HEADERS, timeout: TIMEOUT });
    const $ = cheerio.load(data);

    // LinkedIn shows followers in multiple possible selectors
    let followerText = '';
    const selectors = [
      'span.top-card-layout__first-subline',
      'h3.top-card-layout__first-subline',
      'div.org-top-card-summary-info-list__info-item',
      'p.top-card-layout__first-subline',
    ];

    for (const sel of selectors) {
      const text = $(sel).text();
      if (text && text.toLowerCase().includes('follower')) {
        followerText = text;
        break;
      }
    }

    // Also try searching entire page for "followers" text
    if (!followerText) {
      $('*').each((_, el) => {
        const t = $(el).text().trim();
        if (t.match(/[\d,]+[KkMm]?\s*followers?$/i) && t.length < 50) {
          followerText = t;
          return false;
        }
      });
    }

    const count = parseFollowerCount(followerText);
    cache[key] = { slug, followers: count, checkedAt: new Date().toISOString() };
    saveCompanyCache(cache);

    return cache[key];
  } catch (err) {
    // If we can't scrape, assume unknown (don't filter out)
    cache[key] = { slug, followers: -1, checkedAt: new Date().toISOString(), error: err.message };
    saveCompanyCache(cache);
    return cache[key];
  }
}

/**
 * Filter jobs to only keep companies with 100K+ followers.
 * Companies we couldn't scrape (-1) are kept (benefit of the doubt).
 */
export async function filterByFollowers(jobs, minFollowers = 100000) {
  const uniqueCompanies = [...new Set(jobs.map(j => j.company))];
  console.log(`\n  📊 Checking follower counts for ${uniqueCompanies.length} companies...`);

  let checked = 0;
  for (const company of uniqueCompanies) {
    const result = await getCompanyFollowers(company);
    checked++;
    const display = result.followers === -1
      ? '❓ unknown'
      : result.followers >= minFollowers
        ? `✅ ${formatNumber(result.followers)}`
        : `❌ ${formatNumber(result.followers)}`;

    if (checked <= 20 || result.followers >= minFollowers) {
      console.log(`    ${company}: ${display}`);
    }

    // Small delay to avoid LinkedIn rate limiting
    await sleep(800);
  }

  const cache = loadCompanyCache();
  const filtered = jobs.filter(job => {
    const key = job.company.toLowerCase().trim();
    const info = cache[key];
    if (!info || info.followers === -1) return true; // Keep unknowns
    return info.followers >= minFollowers;
  });

  const removed = jobs.length - filtered.length;
  console.log(`\n  Follower filter: kept ${filtered.length}, removed ${removed} (< ${formatNumber(minFollowers)} followers)\n`);

  return filtered;
}

function formatNumber(n) {
  if (n < 0) return 'unknown';
  if (n >= 100000) return `${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toString();
}

// ── Best-effort platforms (Cloudflare blocks most) ──────────

export async function scrapeWellfound(role) {
  try {
    console.log(`    → WF: "${role}"...`);
    const { data } = await axios.get(`https://wellfound.com/role/r/${role}?country_id=IN`, { headers: HEADERS, timeout: TIMEOUT });
    const $ = cheerio.load(data);
    const nextData = $('script#__NEXT_DATA__').html();
    if (!nextData) return [];
    const parsed = JSON.parse(nextData);
    const listings = parsed?.props?.pageProps?.jobs || [];
    const jobs = listings.map(job => normalize({
      title: job.title || job.job_type,
      company: job.startup?.name || 'Unknown',
      location: job.remote ? 'Remote' : (job.locations?.map(l => l.name).join(', ') || 'India'),
      url: `https://wellfound.com/jobs/${job.id}`,
    }, 'wellfound'));
    console.log(`      ✓ ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    console.warn(`      ✗ Wellfound blocked (${err.response?.status || err.message})`);
    return [];
  }
}

// Careers pages
export async function scrapeCompanyCareers(company) {
  const pages = {
    'Simform': 'https://www.simform.com/careers/',
    'Radixweb': 'https://radixweb.com/career',
    'Persistent Systems': 'https://www.persistent.com/careers/job-listings/',
    'Cogoport': 'https://www.cogoport.com/en/careers',
  };
  const url = pages[company.name];
  if (!url) return [];
  try {
    console.log(`    → ${company.name}: careers page`);
    const { data } = await axios.get(url, { headers: HEADERS, timeout: TIMEOUT });
    const $ = cheerio.load(data);
    const jobs = [];
    ['a:contains("React")', 'a:contains("Node")', 'a:contains("Full Stack")', 'a:contains("MERN")'].forEach(sel => {
      $(sel).each((_, el) => {
        const text = $(el).text().trim();
        const href = $(el).attr('href');
        if (text && text.length < 100) {
          jobs.push(normalize({ title: text, company: company.name, location: company.city, url: href || url }, 'direct'));
        }
      });
    });
    const unique = [...new Map(jobs.map(j => [j.title, j])).values()];
    if (unique.length) console.log(`      ✓ ${unique.length} openings`);
    return unique;
  } catch (err) {
    console.warn(`      ✗ ${company.name}: ${err.message}`);
    return [];
  }
}

// ── Helpers ──────────────────────────────────────────────────
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
