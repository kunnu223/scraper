// ─────────────────────────────────────────────────────────────
// EMAILER TOOL
//
// Two responsibilities:
//   1. SEND — outbound cold emails and applications via Gmail SMTP
//   2. READ — check Gmail inbox for recruiter replies via IMAP
//
// Why IMAP for reading instead of Gmail API?
// Gmail API needs OAuth setup (complicated). IMAP with App Password
// is 5 minutes to configure and works just as well for our use case.
// ─────────────────────────────────────────────────────────────

import nodemailer from 'nodemailer';
import Imap from 'imap';
import { simpleParser } from 'mailparser';
import 'dotenv/config';

// ── SEND ─────────────────────────────────────────────────────

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD, // App Password, not your real password
  },
});

/**
 * Send a single email.
 * Returns { success: true } or { success: false, error: string }
 */
export async function sendEmail({ to, subject, body, replyTo }) {
  try {
    await transporter.sendMail({
      from: `Kunal Kumawat <${process.env.GMAIL_USER}>`,
      to,
      subject,
      text: body,  // Plain text — simpler, higher deliverability than HTML
      replyTo: replyTo || process.env.GMAIL_USER,
    });
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Send a batch of emails with a delay between each.
 * Delay is important — sending 50 emails in 5 seconds looks like spam.
 * 30–60 seconds between emails is safer.
 */
export async function sendBatch(emails, delayMs = 45000) {
  const results = [];

  for (let i = 0; i < emails.length; i++) {
    const email = emails[i];
    console.log(`[Emailer] Sending ${i + 1}/${emails.length} to ${email.to}...`);

    const result = await sendEmail(email);
    results.push({ ...email, ...result });

    if (i < emails.length - 1) {
      console.log(`[Emailer] Waiting ${delayMs / 1000}s before next send...`);
      await sleep(delayMs);
    }
  }

  return results;
}

// ── READ (Check for recruiter replies) ───────────────────────

/**
 * Fetches unread emails from Gmail inbox from the last N days.
 * Filters out job board spam using exclude patterns.
 * Returns an array of parsed email objects.
 */
export function fetchReplies(daysBack = 3) {
  return new Promise((resolve, reject) => {
    const imap = new Imap({
      user: process.env.GMAIL_USER,
      password: process.env.GMAIL_APP_PASSWORD,
      host: process.env.IMAP_HOST || 'imap.gmail.com',
      port: parseInt(process.env.IMAP_PORT || '993'),
      tls: true,
      tlsOptions: { rejectUnauthorized: false },
    });

    const replies = [];

    imap.once('ready', () => {
      imap.openBox('INBOX', false, (err) => {
        if (err) return reject(err);

        // Search for recent unread emails NOT from job boards
        const since = new Date();
        since.setDate(since.getDate() - daysBack);

        imap.search([
          'UNSEEN',
          ['SINCE', since],
          // Exclude automated job board emails
          ['NOT', ['FROM', 'noreply']],
          ['NOT', ['FROM', 'donotreply']],
          ['NOT', ['FROM', 'naukri']],
          ['NOT', ['FROM', 'linkedin']],
          ['NOT', ['FROM', 'indeed']],
        ], (err, uids) => {
          if (err || !uids.length) {
            imap.end();
            return resolve([]);
          }

          const fetch = imap.fetch(uids, { bodies: '', markSeen: false });

          fetch.on('message', (msg) => {
            msg.on('body', (stream) => {
              simpleParser(stream, (err, mail) => {
                if (!err && mail) {
                  replies.push({
                    id: `reply-${Date.now()}-${Math.random().toString(36).slice(2)}`,
                    from: mail.from?.text || '',
                    fromName: mail.from?.value?.[0]?.name || '',
                    subject: mail.subject || '',
                    body: mail.text || mail.html || '',
                    date: mail.date?.toISOString() || new Date().toISOString(),
                    handled: false,
                  });
                }
              });
            });
          });

          fetch.once('end', () => {
            imap.end();
            resolve(replies);
          });
        });
      });
    });

    imap.once('error', reject);
    imap.connect();
  });
}

// ── Helper ───────────────────────────────────────────────────
function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}
