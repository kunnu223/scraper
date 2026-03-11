// ─────────────────────────────────────────────────────────────
// JOBS MODULE — REPLY
//
// Watches Gmail inbox for recruiter replies:
//   1. Detects bounced emails → marks jobs as bounced: true
//   2. Classifies real replies (interested, scheduling, etc.)
//   3. Drafts contextual responses for manual review
//
// Semi-autonomous: AI drafts, YOU approve and send.
// ─────────────────────────────────────────────────────────────

import Groq from 'groq-sdk';
import chalk from 'chalk';
import { fetchReplies } from '../../tools/emailer.js';
import { saveReply, getReplies, markReplyHandled, markJobBounced } from '../../tools/storage.js';
import { profile } from '../../config/profile.js';
import 'dotenv/config';

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// ── Bounce detection indicators ─────────────────────────────
const BOUNCE_INDICATORS = [
  'delivery status notification',
  'undelivered mail',
  'mail delivery failed',
  'message not delivered',
  'returned mail',
  'undeliverable',
  'mailbox not found',
  'address rejected',
  'user unknown',
  'no such user',
  'does not exist',
  'invalid recipient',
];

export async function runReply() {
  console.log(chalk.cyan('\n📬 [Reply] Checking inbox for recruiter replies...\n'));

  let newEmails;
  try {
    newEmails = await fetchReplies(3);
  } catch (err) {
    console.warn('[Reply] IMAP connection failed:', err.message);
    console.log('💡 Check your GMAIL_APP_PASSWORD in .env — it must be a Google App Password, not your real password.');
    return [];
  }

  if (!newEmails.length) {
    console.log('[Reply] No new recruiter emails found. Check back later.');
    return [];
  }

  console.log(`[Reply] Found ${newEmails.length} unread emails. Analyzing...\n`);

  const drafts = [];
  let bounceCount = 0;

  for (const email of newEmails) {
    try {
      // ── Step 1: Check if this is a bounced email ──────────
      if (isBounce(email)) {
        const bouncedCompany = extractCompanyFromBounce(email);
        console.log(chalk.red(`  💥 Bounce detected: ${email.subject}`));
        if (bouncedCompany) {
          const marked = markJobBounced(bouncedCompany);
          console.log(chalk.red(`     Marked ${marked} job(s) for "${bouncedCompany}" as bounced`));
        }
        saveReply({ ...email, analysis: { type: 'bounce' }, draft: null, handled: true });
        bounceCount++;
        continue;
      }

      // ── Step 2: Classify the email ────────────────────────
      console.log(`\n📧 From: ${email.fromName || email.from}`);
      console.log(`   Subject: ${email.subject}`);

      const analysis = await analyzeReply(email);

      console.log(`   Type: ${analysis.type} | Sentiment: ${analysis.sentiment}`);
      console.log(`   Summary: ${analysis.summary}`);

      if (analysis.type === 'automated_rejection') {
        console.log(`   ⏭️ Skipping — automated rejection`);
        saveReply({ ...email, analysis, draft: null, handled: true });
        continue;
      }

      // ── Step 3: Draft the reply ───────────────────────────
      const draft = await draftReply(email, analysis);

      console.log(`\n   ─── DRAFT REPLY ───────────────────────────────────`);
      console.log(`   To: ${email.from}`);
      console.log(`   Subject: Re: ${email.subject}`);
      console.log(`\n${draft.body.split('\n').map(l => '   ' + l).join('\n')}`);
      console.log(`   ────────────────────────────────────────────────────\n`);

      saveReply({
        ...email,
        analysis,
        draft: { subject: `Re: ${email.subject}`, body: draft.body, to: email.from }
      });

      drafts.push({ email, analysis, draft });

    } catch (err) {
      console.warn(`[Reply] Failed for email from ${email.from}: ${err.message}`);
    }
  }

  console.log(chalk.green(`\n✅ [Reply] Done. Drafted ${drafts.length} replies, detected ${bounceCount} bounces.`));
  console.log(`   Review them in data/replies.json or re-run to see all drafts.`);

  return drafts;
}

// ── Bounce detection ────────────────────────────────────────
function isBounce(email) {
  const text = `${email.subject} ${email.body}`.toLowerCase();
  return BOUNCE_INDICATORS.some(indicator => text.includes(indicator));
}

// Try to figure out which company the bounce relates to
function extractCompanyFromBounce(email) {
  // Look for the original recipient email domain in the bounce message
  const body = email.body.toLowerCase();

  // Common bounce patterns include the original recipient email
  const emailRegex = /[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const matches = [...body.matchAll(emailRegex)];

  // The first non-gmail domain in the bounce message is likely the target company
  for (const match of matches) {
    const domain = match[1];
    if (!domain.includes('gmail') && !domain.includes('google') && !domain.includes('mailer-daemon')) {
      // Extract company name from domain (e.g., "simform.com" → "simform")
      return domain.split('.')[0];
    }
  }

  return null;
}

// ── Classify an incoming email ──────────────────────────────
async function analyzeReply(email) {
  const prompt = `
Classify this email reply from a recruiter/HR and summarize it.

From: ${email.from}
Subject: ${email.subject}
Body:
${email.body.slice(0, 1000)}

Return ONLY a JSON object:
{
  "type": "<one of: interested | scheduling | needs_more_info | rejection | automated_rejection | offer | unclear>",
  "sentiment": "<positive | neutral | negative>",
  "summary": "<one sentence summary of what they're saying>",
  "keyQuestion": "<if they asked a question, what is it? else null>",
  "urgency": "<high | medium | low>"
}
  `.trim();

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_tokens: 300,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
  });

  const raw = response.choices[0].message.content.trim();
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Could not parse analysis');

  return JSON.parse(jsonMatch[0]);
}

// ── Draft a reply ───────────────────────────────────────────
async function draftReply(originalEmail, analysis) {
  const context = buildReplyContext(analysis);

  const prompt = `
Draft a reply from Kunal Kumawat to this recruiter email.

── ORIGINAL EMAIL ──
From: ${originalEmail.from}
Subject: ${originalEmail.subject}
Body: ${originalEmail.body.slice(0, 800)}

── EMAIL ANALYSIS ──
Type: ${analysis.type}
Their key question or request: ${analysis.keyQuestion || 'None — they seem interested, move forward'}

── HOW TO RESPOND ──
${context}

── KUNAL'S PROFILE ──
${profile.summary}
Phone: ${profile.phone}
Portfolio: ${profile.portfolio}
Target salary: ${profile.targetSalary}

── REQUIREMENTS ──
- 3–5 sentences max. Short. Human. Natural.
- Simple English. No AI-sounding words.
- Answer their question directly if they asked one.
- Always end with a clear next step (e.g., sharing availability, asking for call).
- If scheduling: offer 2-3 time slots (use "flexible this week" as placeholder).

Return ONLY a JSON object:
{
  "body": "<full reply as plain text with \\n for newlines>"
}
  `.trim();

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_tokens: 500,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.4,
  });

  const raw = response.choices[0].message.content.trim();
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Could not parse draft');

  return JSON.parse(jsonMatch[0]);
}

function buildReplyContext(analysis) {
  const contexts = {
    interested: "They're interested. Express enthusiasm, briefly mention one relevant strength, and suggest a 15-minute call.",
    scheduling: "They want to schedule a call or interview. Confirm you're available and offer 2-3 time slots this week.",
    needs_more_info: "They need more information. Answer their specific question clearly and concisely.",
    rejection: "They've rejected the application but it seems human. Thank them politely and ask if they'd keep your profile for future roles.",
    offer: "They may be making or discussing an offer. Be professional, express genuine interest, ask for written details before committing.",
    unclear: "The intent is unclear. Acknowledge their email and ask one clear clarifying question.",
  };

  return contexts[analysis.type] || contexts.unclear;
}
