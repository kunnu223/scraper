// ─────────────────────────────────────────────────────────────
// JOBS MODULE — DISCOVER (Fast + Follower Filter)
//
// Total requests: ~180 (runs in ~5 minutes, not 1 hour)
//   LinkedIn: 5 keywords × 6 locations × 3 pages = 90
//   Naukri:   5 keywords × 5 locations × 2 pages = 50
//   Indeed:   5 keywords × 4 locations × 2 pages = 40
//
// Post-processing:
//   1. Fuzzy deduplication
//   2. Relevance filter (tech stack, India/Remote, skip irrelevant)
//   3. Follower filter: only companies with 1 Lakh+ (100K+) followers
// ─────────────────────────────────────────────────────────────

import chalk from 'chalk';
import {
  scrapeLinkedIn, scrapeNaukri, scrapeIndeed,
  scrapeWellfound, scrapeCompanyCareers,
  filterByFollowers,
  KEYWORD_VARIANTS, LOCATIONS, NAUKRI_LOCATIONS,
} from '../../tools/scraper.js';
import { saveJobs } from '../../tools/storage.js';
import { targets } from '../../config/targets.js';

const MIN_FOLLOWERS = 100000; // 1 Lakh

export async function runDiscover() {
  const startTime = Date.now();

  console.log(chalk.cyan('\n🔍 [Discover] Starting job hunt...\n'));
  console.log(chalk.dim(`  Keywords:     ${KEYWORD_VARIANTS.length} variants`));
  console.log(chalk.dim(`  Locations:    ${LOCATIONS.length} cities`));
  console.log(chalk.dim(`  Window:       Past 7 days`));
  console.log(chalk.dim(`  Min followers: ${(MIN_FOLLOWERS / 100000).toFixed(0)} Lakh (${MIN_FOLLOWERS / 1000}K)`));
  console.log('');

  const allJobs = [];
  const stats = { linkedin: 0, naukri: 0, indeed: 0, wellfound: 0, direct: 0 };

  // ── 1. LinkedIn ───────────────────────────────────────────
  console.log(chalk.blue('━━━ LINKEDIN ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  for (const keyword of KEYWORD_VARIANTS) {
    console.log(chalk.yellow(`\n  🔎 "${keyword}"`));
    const jobs = await scrapeLinkedIn(keyword, LOCATIONS);
    allJobs.push(...jobs);
    stats.linkedin += jobs.length;
    console.log(chalk.green(`  → ${jobs.length} jobs`));
  }
  console.log(chalk.green(`\n  ✅ LinkedIn: ${stats.linkedin} total\n`));

  // ── 2. Naukri ─────────────────────────────────────────────
  console.log(chalk.blue('━━━ NAUKRI ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  for (const keyword of KEYWORD_VARIANTS) {
    console.log(chalk.yellow(`\n  🔎 "${keyword}"`));
    const jobs = await scrapeNaukri(keyword, NAUKRI_LOCATIONS);
    allJobs.push(...jobs);
    stats.naukri += jobs.length;
    console.log(chalk.green(`  → ${jobs.length} jobs`));
  }
  console.log(chalk.green(`\n  ✅ Naukri: ${stats.naukri} total\n`));

  // ── 3. Indeed ─────────────────────────────────────────────
  console.log(chalk.blue('━━━ INDEED ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  for (const keyword of KEYWORD_VARIANTS) {
    console.log(chalk.yellow(`\n  🔎 "${keyword}"`));
    const jobs = await scrapeIndeed(keyword);
    allJobs.push(...jobs);
    stats.indeed += jobs.length;
    console.log(chalk.green(`  → ${jobs.length} jobs`));
  }
  console.log(chalk.green(`\n  ✅ Indeed: ${stats.indeed} total\n`));

  // ── 4. Wellfound (best-effort) ────────────────────────────
  console.log(chalk.blue('━━━ WELLFOUND (best-effort) ━━━━━━━━━━━━━━━'));
  for (const role of ['full-stack-engineer', 'react-developer']) {
    const jobs = await scrapeWellfound(role);
    allJobs.push(...jobs);
    stats.wellfound += jobs.length;
  }

  // ── 5. Tier 1 careers pages ───────────────────────────────
  console.log(chalk.blue('\n━━━ TIER 1 CAREERS ━━━━━━━━━━━━━━━━━━━━━━━'));
  for (const company of targets.filter(t => t.tier === 1)) {
    const jobs = await scrapeCompanyCareers(company);
    allJobs.push(...jobs);
    stats.direct += jobs.length;
  }

  // ── POST-PROCESSING ───────────────────────────────────────
  console.log(chalk.blue('\n━━━ POST-PROCESSING ━━━━━━━━━━━━━━━━━━━━━━'));
  console.log(`\n  Raw jobs collected: ${chalk.cyan(allJobs.length)}`);

  // Step 1: Dedup
  const deduplicated = fuzzyDeduplicate(allJobs);
  console.log(`  After dedup: ${chalk.cyan(deduplicated.length)}`);

  // Step 2: Relevance filter
  const relevant = deduplicated.filter(isRelevant);
  console.log(`  After relevance filter: ${chalk.cyan(relevant.length)}`);

  // Step 3: Follower filter (1 Lakh+ only)
  console.log(chalk.blue('\n━━━ FOLLOWER FILTER (1L+ only) ━━━━━━━━━━━'));
  const qualified = await filterByFollowers(relevant, MIN_FOLLOWERS);

  // Step 4: Save
  const newCount = saveJobs(qualified);

  // ── Summary ───────────────────────────────────────────────
  const elapsed = ((Date.now() - startTime) / 60000).toFixed(1);

  console.log(chalk.green(`\n╔══════════════════════════════════════════╗`));
  console.log(chalk.green(`║         DISCOVER COMPLETE (${elapsed} min)     ║`));
  console.log(chalk.green(`╚══════════════════════════════════════════╝\n`));
  console.log(`  📊 By Platform:`);
  console.log(`     LinkedIn:    ${chalk.cyan(stats.linkedin)}`);
  console.log(`     Naukri:      ${chalk.cyan(stats.naukri)}`);
  console.log(`     Indeed:      ${chalk.cyan(stats.indeed)}`);
  console.log(`     Wellfound:   ${chalk.cyan(stats.wellfound)}`);
  console.log(`     Direct:      ${chalk.cyan(stats.direct)}`);
  console.log(`\n  📈 Pipeline:`);
  console.log(`     Raw scraped:      ${allJobs.length}`);
  console.log(`     After dedup:      ${deduplicated.length}`);
  console.log(`     After relevance:  ${relevant.length}`);
  console.log(`     After 1L+ filter: ${qualified.length}`);
  console.log(`     New saved:        ${chalk.green(newCount)}`);
  console.log(`     Time:             ${elapsed} minutes\n`);

  return { total: allJobs.length, qualified: qualified.length, new: newCount };
}

// ── Fuzzy deduplication ─────────────────────────────────────
function fuzzyDeduplicate(jobs) {
  const seen = new Map();
  return jobs.filter(job => {
    const t = norm(job.title);
    const c = norm(job.company);
    const key = `${t}::${c}`;
    if (seen.has(key)) return false;
    for (const [k] of seen) {
      const [et, ec] = k.split('::');
      if (sim(t, et) > 0.85 && sim(c, ec) > 0.75) return false;
    }
    seen.set(key, true);
    return true;
  });
}

function norm(s) { return s.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim(); }

function sim(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bg = new Map();
  for (let i = 0; i < a.length - 1; i++) { const k = a.slice(i, i+2); bg.set(k, (bg.get(k)||0)+1); }
  let x = 0;
  for (let i = 0; i < b.length - 1; i++) { const k = b.slice(i, i+2); const c = bg.get(k)||0; if (c > 0) { bg.set(k, c-1); x++; } }
  return (2*x) / (a.length + b.length - 2);
}

// ── Relevance filter ────────────────────────────────────────
function isRelevant(job) {
  const text = `${job.title} ${job.description}`.toLowerCase();
  const loc = `${job.location}`.toLowerCase();

  const techOk = ['react', 'node', 'mern', 'full stack', 'fullstack', 'javascript', 'next.js', 'nextjs', 'typescript', 'express']
    .some(kw => text.includes(kw));

  const skip = ['senior manager', 'vp of', 'director of', 'chief ', '.net developer', 'java developer',
    'php developer', 'python developer', 'angular developer', 'flutter', 'ios developer',
    'android developer', 'data scientist', 'ml engineer', 'devops', '10+ years', '12+ years',
    '15+ years', '8+ years', 'intern', 'internship', 'staff engineer', 'principal', 'architect']
    .some(kw => text.includes(kw));

  const india = ['pune', 'mumbai', 'ahmedabad', 'jaipur', 'indore', 'bangalore', 'bengaluru',
    'hyderabad', 'delhi', 'noida', 'gurgaon', 'gurugram', 'chennai', 'kolkata',
    'remote', 'india', 'maharashtra', 'karnataka', 'telangana', 'gujarat', 'rajasthan']
    .some(city => loc.includes(city));

  return techOk && !skip && india;
}
