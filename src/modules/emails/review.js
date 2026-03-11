// ─────────────────────────────────────────────────────────────
// EMAIL HUNTER MODULE — REVIEW
//
// Displays all found emails in a readable format.
// Also supports manual add/delete operations.
// ─────────────────────────────────────────────────────────────

import chalk from 'chalk';
import { getEmails, addEmailManually, deleteEmail, getEmailStats } from '../../tools/storage.js';

export function runReview() {
  const emails = getEmails();
  const stats = getEmailStats();

  console.log(chalk.cyan('\n📧 [Email Review] All hunted emails\n'));

  // ── Stats ─────────────────────────────────────────────────
  console.log(chalk.yellow('📊 STATS'));
  console.log('──────────────────────────────────────');
  console.log(`  Companies hunted:    ${chalk.white(stats.totalCompanies)}`);
  console.log(`  Total emails:        ${chalk.white(stats.totalEmails)}`);
  console.log(`  Verified (MX ok):    ${chalk.green(stats.verified)}`);
  console.log(`  High confidence:     ${chalk.green(stats.highConfidence)}`);
  if (stats.sources && Object.keys(stats.sources).length > 0) {
    console.log(`  Sources:             ${Object.entries(stats.sources).map(([k,v]) => `${k}(${v})`).join(', ')}`);
  }
  console.log('──────────────────────────────────────\n');

  if (emails.length === 0) {
    console.log('[Review] No emails found yet. Run: node index.js --module emails --action hunt\n');
    return;
  }

  // ── Table display ─────────────────────────────────────────
  // Group by company for readability
  const byCompany = {};
  for (const e of emails) {
    if (!byCompany[e.company]) byCompany[e.company] = [];
    byCompany[e.company].push(e);
  }

  for (const [company, companyEmails] of Object.entries(byCompany)) {
    console.log(chalk.blue(`\n  ${company}`));

    for (const e of companyEmails) {
      const verified = e.verified ? chalk.green('✅ Verified') : chalk.red('❌ Unverified');
      const conf = e.confidence >= 70 ? chalk.green(`${e.confidence}%`) : chalk.yellow(`${e.confidence}%`);
      const source = chalk.dim(`[${e.source}]`);
      const manual = e.manuallyAdded ? chalk.magenta(' (manual)') : '';

      console.log(`    ${e.email} — ${verified} — ${conf} confidence ${source}${manual}`);
      if (e.personName) {
        console.log(chalk.dim(`      ${e.personName}${e.personTitle ? ` — ${e.personTitle}` : ''}`));
      }
    }
  }

  console.log(`\n  Total: ${emails.length} emails across ${Object.keys(byCompany).length} companies\n`);
}

/**
 * Add an email manually from CLI args.
 */
export function addManual(company, email, personName = null) {
  if (!company || !email) {
    console.log('Usage: Provide --company "Name" --email "email@domain.com" [--person "Name"]');
    return;
  }

  addEmailManually({
    company,
    domain: email.split('@')[1],
    email,
    personName,
    personTitle: null,
  });

  console.log(chalk.green(`\n✅ Added: ${email} for ${company}\n`));
}

/**
 * Remove an email by its ID.
 */
export function removeEmailById(emailId) {
  if (!emailId) {
    console.log('Usage: Provide --id "email-id-here"');
    return;
  }

  const deleted = deleteEmail(emailId);
  if (deleted) {
    console.log(chalk.green(`\n✅ Deleted email: ${emailId}\n`));
  } else {
    console.log(chalk.yellow(`\n⚠️  Email not found: ${emailId}\n`));
  }
}
