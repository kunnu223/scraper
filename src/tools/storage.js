// ─────────────────────────────────────────────────────────────
// STORAGE TOOL
//
// A lightweight JSON "database" stored in /data/*.json files.
// Why not a real DB? Because for a personal agent running on
// your machine, flat JSON is faster to set up, easy to inspect,
// and you can open it in any editor to see what's going on.
//
// Structure:
//   data/jobs.json         — all scraped & scored jobs
//   data/emails.json       — hunted HR/recruiter email addresses
//   data/applications.json — jobs you've applied to
//   data/replies.json      — recruiter replies + drafted responses
// ─────────────────────────────────────────────────────────────

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '../../data');

// Ensure data directory exists on first run
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ── Generic read/write helpers ──────────────────────────────

function readDB(filename) {
  const filepath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filepath)) return [];
  return JSON.parse(fs.readFileSync(filepath, 'utf-8'));
}

function writeDB(filename, data) {
  const filepath = path.join(DATA_DIR, filename);
  fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
}

// ─────────────────────────────────────────────────────────────
// ONE-TIME DATA MIGRATION
// Backfills missing fields on existing job records so the new
// modules don't throw undefined errors on old data.
// Safe to re-run — only writes if any field was actually missing.
// ─────────────────────────────────────────────────────────────

function migrateJobsSchema() {
  const jobs = readDB('jobs.json');
  if (!jobs.length) return;

  let migrated = false;
  for (const job of jobs) {
    if (job.bounced === undefined)          { job.bounced = false;  migrated = true; }
    if (job.skipped === undefined)          { job.skipped = false;  migrated = true; }
    if (job.highlightProjects === undefined){ job.highlightProjects = []; migrated = true; }
    if (job.redFlags === undefined)         { job.redFlags = [];    migrated = true; }
    if (job.suggestedAngle === undefined)   { job.suggestedAngle = null; migrated = true; }
    if (job.appliedAt === undefined)        { job.appliedAt = null; migrated = true; }
    if (job.manuallyApproved === undefined) { job.manuallyApproved = false; migrated = true; }
  }

  if (migrated) {
    writeDB('jobs.json', jobs);
    console.log(`[Migration] Backfilled missing fields on ${jobs.length} job records.`);
  }
}

// Auto-run on module load
migrateJobsSchema();

// ── JOBS ───────────────────────────────────────────────────

export function getJobs() {
  return readDB('jobs.json');
}

// Save new jobs, skipping duplicates (matched by job URL or title+company)
export function saveJobs(newJobs) {
  const existing = getJobs();
  const existingKeys = new Set(existing.map(j => j.url || `${j.title}-${j.company}`));

  const fresh = newJobs.filter(j => {
    const key = j.url || `${j.title}-${j.company}`;
    return !existingKeys.has(key);
  });

  writeDB('jobs.json', [...existing, ...fresh]);
  return fresh.length; // Return count of newly added jobs
}

export function updateJob(jobId, updates) {
  const jobs = getJobs();
  const idx = jobs.findIndex(j => j.id === jobId);
  if (idx !== -1) {
    jobs[idx] = { ...jobs[idx], ...updates };
    writeDB('jobs.json', jobs);
  }
}

// Get jobs that have been scored but not yet applied to
export function getPendingJobs(minScore = 6) {
  return getJobs().filter(j => j.score >= minScore && !j.applied && !j.skipped && !j.bounced);
}

// Mark jobs from a bounced company
export function markJobBounced(companyName) {
  const jobs = getJobs();
  let count = 0;
  for (const job of jobs) {
    if (job.company.toLowerCase().includes(companyName.toLowerCase()) && !job.bounced) {
      job.bounced = true;
      count++;
    }
  }
  if (count > 0) writeDB('jobs.json', jobs);
  return count;
}

// ── APPLICATIONS ────────────────────────────────────────────

export function getApplications() {
  return readDB('applications.json');
}

export function saveApplication(application) {
  const apps = getApplications();
  apps.push({ ...application, appliedAt: new Date().toISOString() });
  writeDB('applications.json', apps);
}

// ── REPLIES ─────────────────────────────────────────────────

export function getReplies() {
  return readDB('replies.json');
}

export function saveReply(reply) {
  const replies = getReplies();
  replies.push({ ...reply, savedAt: new Date().toISOString() });
  writeDB('replies.json', replies);
}

export function markReplyHandled(replyId) {
  const replies = getReplies();
  const idx = replies.findIndex(r => r.id === replyId);
  if (idx !== -1) {
    replies[idx].handled = true;
    replies[idx].handledAt = new Date().toISOString();
    writeDB('replies.json', replies);
  }
}

// ── EMAILS (Email Hunter module) ────────────────────────────

export function getEmails() {
  return readDB('emails.json');
}

export function saveEmails(newEmails) {
  const existing = getEmails();
  const existingKeys = new Set(existing.map(e => e.email.toLowerCase()));
  const fresh = newEmails.filter(e => !existingKeys.has(e.email.toLowerCase()));
  writeDB('emails.json', [...existing, ...fresh]);
  return fresh.length;
}

export function updateEmail(emailId, updates) {
  const emails = getEmails();
  const idx = emails.findIndex(e => e.id === emailId);
  if (idx !== -1) {
    emails[idx] = { ...emails[idx], ...updates };
    writeDB('emails.json', emails);
  }
}

export function deleteEmail(emailId) {
  const emails = getEmails();
  const filtered = emails.filter(e => e.id !== emailId);
  writeDB('emails.json', filtered);
  return emails.length !== filtered.length;
}

export function addEmailManually(emailRecord) {
  const emails = getEmails();
  emails.push({
    ...emailRecord,
    id: `email-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    source: 'manual',
    confidence: 100,
    verified: true,
    manuallyAdded: true,
    huntedAt: new Date().toISOString(),
  });
  writeDB('emails.json', emails);
}

/**
 * Find the best email for a given company name.
 * Returns the highest-confidence verified email, or null.
 */
export function getEmailForCompany(companyName) {
  const emails = getEmails();
  return emails
    .filter(e => {
      const eName = e.company.toLowerCase();
      const target = companyName.toLowerCase();
      return eName.includes(target) || target.includes(eName);
    })
    .filter(e => e.verified)
    .sort((a, b) => b.confidence - a.confidence)[0] || null;
}

// ── STATS ───────────────────────────────────────────────────

export function getJobStats() {
  const jobs = getJobs();
  const apps = getApplications();
  const replies = getReplies();

  const scoredJobs = jobs.filter(j => j.score !== null);
  const sources = jobs.reduce((acc, job) => {
    acc[job.source] = (acc[job.source] || 0) + 1;
    return acc;
  }, {});

  return {
    totalScraped: jobs.length,
    totalScored: scoredJobs.length,
    highFit: jobs.filter(j => j.score >= 7).length,
    applied: apps.length,
    replies: replies.length,
    pendingReplies: replies.filter(r => !r.handled).length,
    bounced: jobs.filter(j => j.bounced).length,
    sources,
  };
}

export function getEmailStats() {
  const emails = getEmails();
  const companies = [...new Set(emails.map(e => e.company))];
  const sources = emails.reduce((acc, e) => {
    acc[e.source] = (acc[e.source] || 0) + 1;
    return acc;
  }, {});

  return {
    totalEmails: emails.length,
    totalCompanies: companies.length,
    verified: emails.filter(e => e.verified).length,
    highConfidence: emails.filter(e => e.confidence >= 70).length,
    sources,
  };
}

// Legacy alias for backward compatibility
export function getStats() {
  return getJobStats();
}

export function getJobsByScore(minScore = 0) {
  return getJobs().filter(j => j.score !== null && j.score >= minScore).sort((a, b) => b.score - a.score);
}

export function archiveOldJobs(daysOld = 30) {
  const jobs = getJobs();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysOld);

  const fresh = jobs.filter(j => new Date(j.scrapedAt) > cutoff || j.applied);
  writeDB('jobs.json', fresh);
  return jobs.length - fresh.length;
}
