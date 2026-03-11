// ─────────────────────────────────────────────────────────────
// HUNTER TOOL
//
// The email discovery engine. Implements a 4-step waterfall:
//   Step 1: Hunter.io API (if API key available)
//   Step 2: Apollo.io API (if API key available)
//   Step 3: Page scrape (/careers, /contact, /about)
//   Step 4: Validate (format check + MX record check)
//
// Works with ZERO API keys — falls back to page scraping.
// Hunter.io and Apollo.io are optional boosters.
// ─────────────────────────────────────────────────────────────

import axios from 'axios';
import * as cheerio from 'cheerio';
import dns from 'dns/promises';
import { resolveDomain } from '../config/domains.js';
import 'dotenv/config';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

// HR/Recruiter title keywords for filtering
const HR_TITLES = [
  'hr', 'human resource', 'recruiter', 'talent acquisition',
  'talent', 'hiring', 'people operations', 'people ops',
  'staffing', 'recruitment',
];

// ── Main entry point ────────────────────────────────────────

/**
 * Hunt emails for a single company using the waterfall approach.
 * Returns an array of email records.
 */
export async function huntEmailsForCompany(companyName) {
  const domain = resolveDomain(companyName);
  const results = [];

  console.log(`  🔍 Hunting ${companyName} (${domain})...`);

  // Step 1: Hunter.io
  if (process.env.HUNTER_API_KEY) {
    try {
      const hunterResults = await queryHunterIO(domain);
      results.push(...hunterResults);
      if (hunterResults.length > 0) {
        console.log(`    ✅ Hunter.io: Found ${hunterResults.length} emails`);
      }
    } catch (err) {
      console.warn(`    ⚠️  Hunter.io failed: ${err.message}`);
    }
  }

  // Step 2: Apollo.io (only if Hunter found nothing)
  if (results.length === 0 && process.env.APOLLO_API_KEY) {
    try {
      const apolloResults = await queryApollo(companyName);
      results.push(...apolloResults);
      if (apolloResults.length > 0) {
        console.log(`    ✅ Apollo: Found ${apolloResults.length} emails`);
      }
    } catch (err) {
      console.warn(`    ⚠️  Apollo failed: ${err.message}`);
    }
  }

  // Step 3: Page scraping (if APIs found nothing)
  if (results.length === 0) {
    try {
      const scraped = await scrapeContactPages(domain);
      results.push(...scraped);
      if (scraped.length > 0) {
        console.log(`    ✅ Page scrape: Found ${scraped.length} emails`);
      }
    } catch (err) {
      console.warn(`    ⚠️  Page scrape failed: ${err.message}`);
    }
  }

  // Step 4: Validate all found emails
  const validated = [];
  for (const email of results) {
    const verification = await verifyEmail(email.email);
    validated.push({
      ...email,
      company: companyName,
      domain,
      verified: verification.valid,
      verifyReason: verification.reason,
    });
  }

  if (validated.length === 0) {
    console.log(`    ❌ No emails found for ${companyName}`);
  }

  return validated;
}

// ── Step 1: Hunter.io API ───────────────────────────────────

export async function queryHunterIO(domain) {
  const apiKey = process.env.HUNTER_API_KEY;
  if (!apiKey) return [];

  const url = `https://api.hunter.io/v2/domain-search?domain=${domain}&api_key=${apiKey}&limit=10`;

  const { data } = await axios.get(url, { timeout: 10000 });
  const emails = data?.data?.emails || [];

  return emails
    .filter(e => {
      // Prefer personal emails with HR/recruiter titles
      const title = (e.position || '').toLowerCase();
      const isHR = HR_TITLES.some(t => title.includes(t));
      return e.value && (isHR || e.type === 'personal');
    })
    .map(e => ({
      email: e.value,
      personName: [e.first_name, e.last_name].filter(Boolean).join(' ') || null,
      personTitle: e.position || null,
      source: 'hunter.io',
      confidence: e.confidence || 50,
    }));
}

// ── Step 2: Apollo.io API ───────────────────────────────────

export async function queryApollo(companyName) {
  const apiKey = process.env.APOLLO_API_KEY;
  if (!apiKey) return [];

  const url = 'https://api.apollo.io/v1/mixed_people/search';

  const { data } = await axios.post(url, {
    q_organization_name: companyName,
    person_titles: ['HR', 'Recruiter', 'Talent Acquisition', 'People Operations', 'Hiring Manager'],
    page: 1,
    per_page: 10,
  }, {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      'X-Api-Key': apiKey,
    },
    timeout: 10000,
  });

  const people = data?.people || [];

  return people
    .filter(p => p.email)
    .map(p => ({
      email: p.email,
      personName: [p.first_name, p.last_name].filter(Boolean).join(' ') || null,
      personTitle: p.title || null,
      source: 'apollo',
      confidence: p.email_status === 'verified' ? 90 : 60,
    }));
}

// ── Step 3: Page scraping ───────────────────────────────────

export async function scrapeContactPages(domain) {
  const emails = new Set();
  const results = [];

  // Pages to check for contact info
  const paths = ['/careers', '/contact', '/about', '/team', '/contact-us', '/about-us'];

  for (const pagePath of paths) {
    try {
      const url = `https://${domain}${pagePath}`;
      const { data } = await axios.get(url, {
        headers: HEADERS,
        timeout: 8000,
        maxRedirects: 3,
      });

      // Extract emails via regex
      const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const found = data.match(emailRegex) || [];

      for (const email of found) {
        const lower = email.toLowerCase();
        // Filter out generic/automated emails
        const skipPrefixes = ['noreply', 'no-reply', 'support', 'info@', 'admin@', 'webmaster', 'sales@', 'marketing@', 'test@'];
        const shouldSkip = skipPrefixes.some(prefix => lower.startsWith(prefix));

        if (!shouldSkip && !emails.has(lower) && lower.includes(domain.split('.')[0])) {
          emails.add(lower);
          results.push({
            email: lower,
            personName: null,
            personTitle: null,
            source: 'page-scrape',
            confidence: 40, // Lower confidence for scraped emails
          });
        }
      }

      await sleep(500);
    } catch (_) {
      // Page doesn't exist or failed — expected for many paths
    }
  }

  return results;
}

// ── Step 4: Email verification ──────────────────────────────

/**
 * Verify an email address:
 *   1. Format check (regex)
 *   2. MX record check (domain has a mail server)
 */
export async function verifyEmail(email) {
  // Format check
  const formatRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!formatRegex.test(email)) {
    return { valid: false, reason: 'Invalid format' };
  }

  // MX record check
  const domain = email.split('@')[1];
  try {
    const mxRecords = await dns.resolveMx(domain);
    if (mxRecords.length > 0) {
      return { valid: true, reason: 'MX records found' };
    } else {
      return { valid: false, reason: 'No MX records' };
    }
  } catch (err) {
    return { valid: false, reason: `DNS lookup failed: ${err.code || err.message}` };
  }
}

// ── Helper ──────────────────────────────────────────────────
function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}
