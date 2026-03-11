// ─────────────────────────────────────────────────────────────
// EMAIL HUNTER MODULE — HUNT
//
// Takes company names and finds real HR/recruiter emails.
// Uses a 4-step waterfall:
//   1. Hunter.io API (if key available)
//   2. Apollo.io API (if key available)
//   3. Scrape /careers, /contact, /about pages
//   4. Validate via MX record check
//
// Can hunt all companies from jobs.json, or a single company.
// Saves results to data/emails.json.
// ─────────────────────────────────────────────────────────────

import chalk from 'chalk';
import { getJobs, getEmails, saveEmails } from '../../tools/storage.js';
import { huntEmailsForCompany } from '../../tools/hunter.js';

export async function runHunt(options = {}) {
  console.log(chalk.cyan('\n🔎 [Email Hunt] Starting email discovery...\n'));

  // ── 1. Build the company list ─────────────────────────────
  let companies;

  if (options.company) {
    // Single company mode
    companies = [options.company];
    console.log(`[Hunt] Targeting single company: ${options.company}\n`);
  } else {
    // Pull unique company names from jobs.json
    const jobs = getJobs();
    companies = [...new Set(jobs.map(j => j.company))];
    console.log(`[Hunt] Found ${companies.length} unique companies from jobs.json\n`);
  }

  // ── 2. Filter out companies we already have emails for ────
  const existingEmails = getEmails();
  const hunted = new Set(existingEmails.map(e => e.company.toLowerCase()));
  const toHunt = options.company
    ? companies // Always hunt if explicitly specified
    : companies.filter(c => !hunted.has(c.toLowerCase()));

  if (toHunt.length === 0) {
    console.log('[Hunt] All companies already have emails in emails.json. Nothing to hunt.');
    return { hunted: 0, found: 0 };
  }

  console.log(`[Hunt] ${toHunt.length} companies to hunt (${companies.length - toHunt.length} already done)\n`);

  // ── 3. Hunt each company ──────────────────────────────────
  let totalFound = 0;

  for (let i = 0; i < toHunt.length; i++) {
    const company = toHunt[i];
    console.log(chalk.blue(`\n[${i + 1}/${toHunt.length}] Hunting: ${company}`));

    try {
      const results = await huntEmailsForCompany(company);

      if (results.length > 0) {
        const toSave = results.map(r => ({
          id: `email-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          company: r.company,
          domain: r.domain,
          email: r.email,
          personName: r.personName || null,
          personTitle: r.personTitle || null,
          source: r.source,
          confidence: r.confidence,
          verified: r.verified,
          verifyReason: r.verifyReason || null,
          manuallyAdded: false,
          huntedAt: new Date().toISOString(),
        }));

        const newCount = saveEmails(toSave);
        totalFound += newCount;

        for (const e of toSave) {
          const verifiedIcon = e.verified ? '✅' : '❌';
          console.log(`    ${verifiedIcon} ${e.email} (${e.source}, ${e.confidence}% confidence)`);
          if (e.personName) console.log(`       → ${e.personName}${e.personTitle ? ` — ${e.personTitle}` : ''}`);
        }
      }

      // Rate limit between companies
      await sleep(2000);

    } catch (err) {
      console.warn(chalk.yellow(`    ⚠️  Failed for ${company}: ${err.message}`));
    }
  }

  // ── 4. Summary ────────────────────────────────────────────
  console.log(chalk.green(`\n✅ [Email Hunt] Done.`));
  console.log(`   Companies processed: ${toHunt.length}`);
  console.log(`   New emails found: ${totalFound}`);
  console.log(`   Total emails in database: ${getEmails().length}\n`);

  return { hunted: toHunt.length, found: totalFound };
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}
