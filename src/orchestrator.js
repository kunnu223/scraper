// ─────────────────────────────────────────────────────────────
// ORCHESTRATOR
//
// The "brain" that coordinates all three agents.
//
// Think of it like a factory assembly line:
//   Discovery Agent  → finds raw jobs (raw materials)
//   Scoring Agent    → ranks and annotates them (quality control)
//   Application Agent → writes and sends emails (shipping)
//   Reply Agent      → handles incoming responses (customer support)
//
// The orchestrator decides when each agent runs and in what order.
// ─────────────────────────────────────────────────────────────

import cron from 'node-cron';
import chalk from 'chalk';
import { runDiscovery } from './agents/discovery-agent.js';
import { runScoring } from './agents/scoring-agent.js';
import { runApplications } from './agents/application-agent.js';
import { runReplyAgent } from './agents/reply-agent.js';
import { getJobs, getApplications, getReplies } from './tools/storage.js';

export async function runOrchestrator(mode = 'full') {

  printBanner();

  switch (mode) {

    // ── Full pipeline run ─────────────────────────────────────
    // Runs everything: discover → score → apply
    // Use this for your daily morning run
    case 'full':
      console.log(chalk.cyan('\n🚀 Running FULL pipeline...\n'));
      await runDiscovery();
      await runScoring();
      await runApplications({ autoSend: false }); // Review before sending
      printStats();
      break;

    // ── Discovery only ────────────────────────────────────────
    // Just scrape and save new jobs, don't send anything
    case 'discover':
      await runDiscovery();
      break;

    // ── Scoring only ──────────────────────────────────────────
    // Score jobs already in the DB (good for running after discovery)
    case 'score':
      await runScoring();
      break;

    // ── Apply only ────────────────────────────────────────────
    // Generate and send applications for high-scoring jobs
    case 'apply':
      await runApplications({ autoSend: true });
      break;

    // ── Check replies ─────────────────────────────────────────
    // Read inbox and draft responses to recruiter emails
    case 'reply':
      await runReplyAgent();
      break;

    // ── Stats only ────────────────────────────────────────────
    // Just show current pipeline status without running anything
    case 'stats':
      printStats();
      break;

    default:
      console.log(`Unknown mode: ${mode}. Use: full | discover | score | apply | reply | stats`);
  }
}

// ── Schedule automated runs ───────────────────────────────────
// This sets up cron jobs so the agent runs automatically.
// You don't need to manually trigger it every day.
export function startScheduler() {
  console.log(chalk.green('\n⏰ Scheduler started. Agent will run automatically.\n'));

  // ── 7:30 AM every weekday — Discovery + Scoring
  // Jobs are freshest in the morning. This runs before you wake up
  // so your scored shortlist is waiting for you.
  cron.schedule('30 7 * * 1-5', async () => {
    console.log(chalk.cyan('\n[Cron] 7:30 AM — Running discovery + scoring...\n'));
    await runDiscovery();
    await runScoring();
    printStats();
  }, { timezone: 'Asia/Kolkata' });

  // ── 10:30 AM every Tue/Wed/Thu — Send applications
  // Only on email days (as per your schedule).
  // autoSend: false means it generates drafts for you to review
  cron.schedule('30 10 * * 2,3,4', async () => {
    console.log(chalk.cyan('\n[Cron] 10:30 AM email day — Generating applications...\n'));
    await runApplications({ autoSend: false });
  }, { timezone: 'Asia/Kolkata' });

  // ── 7:00 PM every day — Check for replies
  // Recruiters typically reply during office hours.
  // Evening check catches same-day replies.
  cron.schedule('0 19 * * *', async () => {
    console.log(chalk.cyan('\n[Cron] 7:00 PM — Checking for recruiter replies...\n'));
    await runReplyAgent();
  }, { timezone: 'Asia/Kolkata' });

  console.log('   📅 7:30 AM weekdays  → Discover + Score new jobs');
  console.log('   📅 10:30 AM Tue/Wed/Thu → Generate application emails');
  console.log('   📅 7:00 PM daily     → Check and draft replies to recruiters\n');
}

// ── Print current pipeline stats ─────────────────────────────
function printStats() {
  const jobs = getJobs();
  const apps = getApplications();
  const replies = getReplies();

  const scored = jobs.filter(j => j.score !== null);
  const highScore = jobs.filter(j => j.score >= 7);
  const applied = jobs.filter(j => j.applied);
  const pendingReplies = replies.filter(r => !r.handled);

  console.log(chalk.yellow('\n📊 PIPELINE STATS'));
  console.log('─────────────────────────────────────────');
  console.log(`  Jobs scraped:        ${chalk.white(jobs.length)}`);
  console.log(`  Jobs scored:         ${chalk.white(scored.length)}`);
  console.log(`  High-fit jobs (≥7):  ${chalk.green(highScore.length)}`);
  console.log(`  Applied:             ${chalk.cyan(applied.length)}`);
  console.log(`  Pending replies:     ${chalk.yellow(pendingReplies.length)}`);
  console.log('─────────────────────────────────────────\n');
}

// ── ASCII banner ─────────────────────────────────────────────
function printBanner() {
  console.log(chalk.cyan(`
  ╔══════════════════════════════════════════╗
  ║         JOB AGENT — Mission Job Switch   ║
  ║    Finds → Scores → Applies → Replies    ║
  ╚══════════════════════════════════════════╝
  `));
}
