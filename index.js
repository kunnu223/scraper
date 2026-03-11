// ─────────────────────────────────────────────────────────────
// JOB AGENT v2 — CLI ENTRY POINT
//
// Two independent modules:
//   Jobs Module:  discover → score → apply → reply
//   Email Hunter: hunt → review
//
// Usage:
//   node index.js --module jobs --action discover
//   node index.js --module jobs --action score
//   node index.js --module jobs --action apply
//   node index.js --module jobs --action reply
//   node index.js --module jobs --action full
//   node index.js --module jobs --action stats
//
//   node index.js --module emails --action hunt
//   node index.js --module emails --action hunt --company "Simform"
//   node index.js --module emails --action review
//   node index.js --module emails --action add --company "X" --email "hr@x.com" --person "Name"
//
//   npm run dev          → starts dashboard + runs full pipeline
//   npm run dashboard    → http://localhost:3737 (server only)
// ─────────────────────────────────────────────────────────────

import 'dotenv/config';
import chalk from 'chalk';

// ── Validate env before doing anything ──────────────────────
if (!process.env.GROQ_API_KEY) {
  console.error('\n❌ Missing GROQ_API_KEY in your .env file');
  console.error('   Copy .env.example to .env and add your Groq key\n');
  process.exit(1);
}

// ── Parse CLI arguments ─────────────────────────────────────
function getArg(name) {
  const args = process.argv.slice(2);
  // Support both --flag=value and --flag value
  const eqArg = args.find(a => a.startsWith(`${name}=`));
  if (eqArg) return eqArg.split('=')[1];

  const idx = args.indexOf(name);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return null;
}

const module_ = getArg('--module') || 'jobs';
const action  = getArg('--action') || 'full';
const company = getArg('--company');
const email   = getArg('--email');
const person  = getArg('--person');

// ── Banner ──────────────────────────────────────────────────
console.log(chalk.cyan(`
  ╔══════════════════════════════════════════╗
  ║      JOB AGENT v2 — Modular Edition     ║
  ║   Jobs Module  ←→  Email Hunter Module  ║
  ╚══════════════════════════════════════════╝
`));

// ── Route to correct module ─────────────────────────────────
async function main() {
  switch (module_) {

    // ── JOBS MODULE ─────────────────────────────────────────
    case 'jobs': {
      switch (action) {
        case 'discover': {
          const { runDiscover } = await import('./src/modules/jobs/discover.js');
          await runDiscover();
          break;
        }
        case 'score': {
          const { runScore } = await import('./src/modules/jobs/score.js');
          await runScore();
          break;
        }
        case 'apply': {
          const { runApply } = await import('./src/modules/jobs/apply.js');
          await runApply({ autoSend: false });
          break;
        }
        case 'reply': {
          const { runReply } = await import('./src/modules/jobs/reply.js');
          await runReply();
          break;
        }
        case 'full': {
          console.log(chalk.cyan('🚀 Running FULL jobs pipeline...\n'));
          const { runDiscover } = await import('./src/modules/jobs/discover.js');
          const { runScore } = await import('./src/modules/jobs/score.js');
          const { runApply } = await import('./src/modules/jobs/apply.js');
          await runDiscover();
          await runScore();
          await runApply({ autoSend: false });
          // Print stats at the end
          const { getJobStats } = await import('./src/tools/storage.js');
          const stats = getJobStats();
          printJobStats(stats);
          break;
        }
        case 'stats': {
          const { getJobStats } = await import('./src/tools/storage.js');
          const stats = getJobStats();
          printJobStats(stats);
          break;
        }
        default:
          console.log(`Unknown jobs action: "${action}"`);
          printUsage();
      }
      break;
    }

    // ── EMAIL HUNTER MODULE ─────────────────────────────────
    case 'emails': {
      switch (action) {
        case 'hunt': {
          const { runHunt } = await import('./src/modules/emails/hunt.js');
          await runHunt({ company: company || null });
          break;
        }
        case 'review': {
          const { runReview } = await import('./src/modules/emails/review.js');
          runReview();
          break;
        }
        case 'add': {
          const { addManual } = await import('./src/modules/emails/review.js');
          addManual(company, email, person);
          break;
        }
        default:
          console.log(`Unknown emails action: "${action}"`);
          printUsage();
      }
      break;
    }

    // ── DEV MODE — server + full pipeline in one command ───
    case 'dev': {
      // 1. Start the dashboard server
      const express = (await import('express')).default;
      const path = (await import('path')).default;
      const { fileURLToPath } = await import('url');
      const storage = await import('./src/tools/storage.js');

      const __dirname = path.dirname(fileURLToPath(import.meta.url));
      const app = express();
      const PORT = process.env.PORT || 3737;

      app.use(express.json());
      app.use(express.static(path.join(__dirname, 'public')));

      // Jobs API
      app.get('/api/stats', (req, res) => res.json(storage.getJobStats()));
      app.get('/api/jobs', (req, res) => {
        const jobs = storage.getJobs().sort((a, b) => {
          if (a.score === null && b.score === null) return 0;
          if (a.score === null) return 1;
          if (b.score === null) return -1;
          return b.score - a.score;
        });
        res.json(jobs);
      });
      app.post('/api/jobs/:id/skip', (req, res) => {
        storage.updateJob(req.params.id, { skipped: true });
        res.json({ success: true });
      });
      app.post('/api/jobs/:id/apply', (req, res) => {
        storage.updateJob(req.params.id, { manuallyApproved: true });
        res.json({ success: true });
      });

      // Email Hunter API
      app.get('/api/emails', (req, res) => {
        const emails = storage.getEmails().sort((a, b) => {
          if (a.verified && !b.verified) return -1;
          if (!a.verified && b.verified) return 1;
          return b.confidence - a.confidence;
        });
        res.json(emails);
      });
      app.get('/api/emails/stats', (req, res) => res.json(storage.getEmailStats()));
      app.post('/api/emails', (req, res) => {
        const { company, email, personName, personTitle } = req.body;
        if (!company || !email) return res.status(400).json({ error: 'company and email required' });
        storage.addEmailManually({ company, domain: email.split('@')[1], email, personName: personName || null, personTitle: personTitle || null });
        res.json({ success: true });
      });
      app.delete('/api/emails/:id', (req, res) => {
        const deleted = storage.deleteEmail(req.params.id);
        deleted ? res.json({ success: true }) : res.status(404).json({ error: 'Not found' });
      });

      app.listen(PORT, () => {
        console.log(chalk.green(`\n🚀 Dashboard running at http://localhost:${PORT}\n`));
      });

      // 2. Run the full pipeline
      console.log(chalk.cyan('🔄 Starting full pipeline: discover → score → apply\n'));
      try {
        const { runDiscover } = await import('./src/modules/jobs/discover.js');
        const { runScore } = await import('./src/modules/jobs/score.js');
        const { runApply } = await import('./src/modules/jobs/apply.js');

        await runDiscover();
        await runScore();
        await runApply({ autoSend: false });

        const stats = storage.getJobStats();
        printJobStats(stats);
      } catch (err) {
        console.warn(chalk.yellow(`\n⚠️  Pipeline error: ${err.message}`));
        console.log('The dashboard is still running — pipeline errors don\'t crash the server.\n');
      }

      console.log(chalk.green('\n✅ Pipeline complete. Dashboard still running at http://localhost:' + PORT));
      console.log('   Press Ctrl+C to stop.\n');

      // Keep the process alive (server stays running)
      break;
    }

    default:
      console.log(`Unknown module: "${module_}"`);
      printUsage();
  }
}

// ── Stats display ───────────────────────────────────────────
function printJobStats(stats) {
  console.log(chalk.yellow('\n📊 PIPELINE STATS'));
  console.log('─────────────────────────────────────────');
  console.log(`  Jobs scraped:        ${chalk.white(stats.totalScraped)}`);
  console.log(`  Jobs scored:         ${chalk.white(stats.totalScored)}`);
  console.log(`  High-fit jobs (≥7):  ${chalk.green(stats.highFit)}`);
  console.log(`  Applied:             ${chalk.cyan(stats.applied)}`);
  console.log(`  Bounced:             ${chalk.red(stats.bounced)}`);
  console.log(`  Pending replies:     ${chalk.yellow(stats.pendingReplies)}`);
  console.log('─────────────────────────────────────────\n');
}

// ── Help text ───────────────────────────────────────────────
function printUsage() {
  console.log(`
${chalk.cyan('USAGE:')}

${chalk.yellow('Jobs Module:')}
  node index.js --module jobs --action discover     Scrape all platforms
  node index.js --module jobs --action score        AI score unscored jobs
  node index.js --module jobs --action apply        Generate application emails
  node index.js --module jobs --action reply        Check inbox for replies
  node index.js --module jobs --action full         Run all three in sequence
  node index.js --module jobs --action stats        Show pipeline stats

${chalk.yellow('Email Hunter Module:')}
  node index.js --module emails --action hunt                         Hunt all companies from jobs.json
  node index.js --module emails --action hunt --company "Simform"     Hunt a specific company
  node index.js --module emails --action review                       Show all found emails
  node index.js --module emails --action add --company "X" --email "hr@x.com"   Add email manually

${chalk.yellow('Dashboard:')}
  npm run dashboard                                 http://localhost:3737
  `);
}

// ── Run ─────────────────────────────────────────────────────
main().catch(err => {
  console.error(chalk.red(`\n❌ Fatal error: ${err.message}`));
  console.error(err.stack);
  process.exit(1);
});
