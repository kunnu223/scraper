// ─────────────────────────────────────────────────────────────
// DASHBOARD SERVER
//
// Express server serving the two-tab dashboard:
//   /jobs   tab — job pipeline view
//   /emails tab — email hunter view
//
// API routes for both modules.
// ─────────────────────────────────────────────────────────────

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getJobs, getApplications, getJobStats, updateJob,
  getEmails, getEmailStats, addEmailManually, deleteEmail,
} from './src/tools/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3737;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ═══════════════════════════════════════════════════════════
// JOBS API
// ═══════════════════════════════════════════════════════════

app.get('/api/stats', (req, res) => {
  res.json(getJobStats());
});

app.get('/api/jobs', (req, res) => {
  const jobs = getJobs();
  const sorted = jobs.sort((a, b) => {
    if (a.score === null && b.score === null) return 0;
    if (a.score === null) return 1;
    if (b.score === null) return -1;
    return b.score - a.score;
  });
  res.json(sorted);
});

app.post('/api/jobs/:id/skip', (req, res) => {
  updateJob(req.params.id, { skipped: true });
  res.json({ success: true });
});

app.post('/api/jobs/:id/apply', (req, res) => {
  updateJob(req.params.id, { manuallyApproved: true });
  res.json({ success: true, message: "Job marked for application" });
});

// ═══════════════════════════════════════════════════════════
// EMAIL HUNTER API
// ═══════════════════════════════════════════════════════════

app.get('/api/emails', (req, res) => {
  const emails = getEmails();
  // Sort: verified first, then by confidence desc
  const sorted = emails.sort((a, b) => {
    if (a.verified && !b.verified) return -1;
    if (!a.verified && b.verified) return 1;
    return b.confidence - a.confidence;
  });
  res.json(sorted);
});

app.get('/api/emails/stats', (req, res) => {
  res.json(getEmailStats());
});

app.post('/api/emails', (req, res) => {
  const { company, email, personName, personTitle } = req.body;
  if (!company || !email) {
    return res.status(400).json({ error: 'company and email are required' });
  }
  addEmailManually({
    company,
    domain: email.split('@')[1],
    email,
    personName: personName || null,
    personTitle: personTitle || null,
  });
  res.json({ success: true, message: 'Email added' });
});

app.delete('/api/emails/:id', (req, res) => {
  const deleted = deleteEmail(req.params.id);
  if (deleted) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Email not found' });
  }
});

// ═══════════════════════════════════════════════════════════
// START
// ═══════════════════════════════════════════════════════════

app.listen(PORT, () => {
  console.log(`\n🚀 Dashboard running at http://localhost:${PORT}`);
  console.log(`   Open this in your browser to view Jobs & Email Hunter.\n`);
});
