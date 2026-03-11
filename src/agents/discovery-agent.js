// ─────────────────────────────────────────────────────────────
// DISCOVERY AGENT
//
// This agent's only job: find jobs. It runs all scrapers,
// deduplicates results, and saves them to local storage.
//
// It's designed to be run on a cron schedule — once a day
// in the morning before you wake up, so your scored list
// is ready by the time you open your laptop.
// ─────────────────────────────────────────────────────────────

import { scrapeLinkedIn, scrapeNaukri, scrapeWellfound, scrapeCompanyCareers } from '../tools/scraper.js';
import { saveJobs } from '../tools/storage.js';
import { targets } from '../config/targets.js';
import { profile } from '../config/profile.js';

export async function runDiscovery() {
  console.log('\n🔍 [Discovery Agent] Starting job hunt...\n');

  const allJobs = [];

  // ── Step 1: Scrape major job boards ────────────────────────
  // We search for your role across all target locations.
  // The keywords cover both exact and related searches.

  const keywords = [
    'MERN Stack Developer',
    'React Node Developer',
    'Full Stack JavaScript Developer',
    'React.js Node.js Developer',
  ];

  // LinkedIn — best for Indian job market, especially product companies
  console.log('[Discovery] Scraping LinkedIn...');
  for (const keyword of keywords.slice(0, 2)) { // Limit to first 2 to avoid rate limit
    const jobs = await scrapeLinkedIn(keyword, profile.locations);
    allJobs.push(...jobs);
    console.log(`  → LinkedIn "${keyword}": found ${jobs.length} jobs`);
  }

  // Naukri — still the biggest job board in India, can't skip this
  console.log('\n[Discovery] Scraping Naukri...');
  for (const keyword of keywords.slice(0, 2)) {
    const jobs = await scrapeNaukri(keyword.toLowerCase(), profile.locations.filter(l => l !== 'Remote'));
    allJobs.push(...jobs);
    console.log(`  → Naukri "${keyword}": found ${jobs.length} jobs`);
  }

  // Wellfound — best for startup roles, which often pay well and move fast
  console.log('\n[Discovery] Scraping Wellfound...');
  const wellfoundRoles = ['full-stack-engineer', 'react-developer', 'nodejs-developer'];
  for (const role of wellfoundRoles) {
    const jobs = await scrapeWellfound(role);
    allJobs.push(...jobs);
    console.log(`  → Wellfound "${role}": found ${jobs.length} jobs`);
  }

  // ── Step 2: Scrape Tier 1 companies directly ─────────────
  // Instead of waiting for them to post on job boards,
  // we check their careers pages directly. This often surfaces
  // openings that aren't listed on LinkedIn yet.

  console.log('\n[Discovery] Checking Tier 1 companies directly...');
  const tier1 = targets.filter(t => t.tier === 1);

  for (const company of tier1) {
    const jobs = await scrapeCompanyCareers(company);
    if (jobs.length > 0) {
      console.log(`  → ${company.name}: found ${jobs.length} relevant openings`);
      allJobs.push(...jobs);
    }
  }

  // ── Step 3: Deduplicate ────────────────────────────────────
  // Before saving, remove duplicates within this batch too.
  // A job is a duplicate if same title + same company.
  const seen = new Set();
  const deduplicated = allJobs.filter(job => {
    const key = `${job.title.toLowerCase()}-${job.company.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // ── Step 4: Filter obviously irrelevant jobs ───────────────
  // Quick keyword filter before sending to AI scoring — saves API costs
  const relevant = deduplicated.filter(job => isRelevant(job));

  // ── Step 5: Save to local DB ───────────────────────────────
  const newCount = saveJobs(relevant);

  console.log(`\n✅ [Discovery Agent] Done.`);
  console.log(`   Total found: ${allJobs.length}`);
  console.log(`   After dedup: ${deduplicated.length}`);
  console.log(`   After filter: ${relevant.length}`);
  console.log(`   New (not seen before): ${newCount}\n`);

  return { total: allJobs.length, relevant: relevant.length, new: newCount };
}

// ── Quick pre-filter before AI scoring ──────────────────────
// ── Quick pre-filter before AI scoring ──────────────────────
// This is a cheap regex check to skip obviously wrong jobs
// (manager roles, Java, PHP, etc.) before wasting Claude API tokens.
function isRelevant(job) {
  const text = `${job.title} ${job.description}`.toLowerCase();
  const locationText = `${job.location}`.toLowerCase();

  // Must contain at least one of these
  const mustHaveAny = ['react', 'node', 'mern', 'full stack', 'fullstack', 'javascript', 'next.js', 'nextjs'];
  const hasTech = mustHaveAny.some(kw => text.includes(kw));

  // Skip if contains any of these (wrong level or wrong stack)
  const skipIfContains = [
    'senior manager', 'vp of', 'director of', 'chief ',
    '.net developer', 'java developer', 'php developer',
    'angular developer', 'flutter developer', 'ios developer',
    'android developer', 'data scientist', 'ml engineer',
    '10+ years', '12+ years', '15+ years', '5+ years', '8+ years',
    'intern', 'internship', 'staff engineer', 'principal engineer'
  ];
  const shouldSkip = skipIfContains.some(kw => text.includes(kw));

  // Optional: Location filtering. We only want jobs in India or remote.
  // Many Indian cities are in profile.locations
  const targetLocations = profile.locations.map(l => l.toLowerCase());
  // If targetLocations has 'remote', we add basic checks.
  const isRemote = locationText.includes('remote');
  const isIndia = locationText.includes('india') || targetLocations.some(l => locationText.includes(l));
  
  // Strict check: if not remote and not in India/target locations, skip
  const locationValid = isRemote || isIndia;

  return hasTech && !shouldSkip && locationValid;
}
