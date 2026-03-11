// ─────────────────────────────────────────────────────────────
// REPLY AGENT
//
// This agent watches your inbox and handles recruiter replies.
// When a recruiter responds to your cold email, this agent:
//   1. Reads the email and classifies it (interested, rejected,
//      needs more info, scheduling, etc.)
//   2. Drafts a contextual reply for your review
//   3. Shows you the draft — you approve and send
//
// This is intentionally semi-autonomous: the AI drafts,
// but YOU decide what gets sent. Recruiters can tell when
// replies are robotic, so a human review pass is smart.
// ─────────────────────────────────────────────────────────────

// FREE VERSION: Uses Groq API (free tier) with Llama 3.3 70B.
import Groq from 'groq-sdk';
import { fetchReplies } from '../tools/emailer.js';
import { saveReply, getReplies, markReplyHandled } from '../tools/storage.js';
import { profile } from '../config/profile.js';
import 'dotenv/config';

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function runReplyAgent() {
  console.log('\n📬 [Reply Agent] Checking inbox for recruiter replies...\n');

  // ── Step 1: Fetch new emails ──────────────────────────────
  let newEmails;
  try {
    newEmails = await fetchReplies(3); // Last 3 days
  } catch (err) {
    console.warn('[Reply Agent] IMAP connection failed:', err.message);
    console.log('💡 Check your GMAIL_APP_PASSWORD in .env — it must be a Google App Password, not your real password.');
    return;
  }

  if (!newEmails.length) {
    console.log('[Reply Agent] No new recruiter emails found. Check back later.');
    return;
  }

  console.log(`[Reply Agent] Found ${newEmails.length} unread emails. Analyzing...\n`);

  const drafts = [];

  for (const email of newEmails) {
    try {
      console.log(`\n📧 From: ${email.fromName || email.from}`);
      console.log(`   Subject: ${email.subject}`);

      // ── Step 2: Classify the email ──────────────────────────
      const analysis = await analyzeReply(email);

      console.log(`   Type: ${analysis.type} | Sentiment: ${analysis.sentiment}`);
      console.log(`   Summary: ${analysis.summary}`);

      // Don't draft replies to clear rejections with no path forward
      if (analysis.type === 'automated_rejection') {
        console.log(`   ⏭️ Skipping — automated rejection`);
        saveReply({ ...email, analysis, draft: null, handled: true });
        continue;
      }

      // ── Step 3: Draft the reply ─────────────────────────────
      const draft = await draftReply(email, analysis);

      console.log(`\n   ─── DRAFT REPLY ───────────────────────────────────`);
      console.log(`   To: ${email.from}`);
      console.log(`   Subject: Re: ${email.subject}`);
      console.log(`\n${draft.body.split('\n').map(l => '   ' + l).join('\n')}`);
      console.log(`   ────────────────────────────────────────────────────\n`);

      // Save with draft for review
      saveReply({
        ...email,
        analysis,
        draft: { subject: `Re: ${email.subject}`, body: draft.body, to: email.from }
      });

      drafts.push({ email, analysis, draft });

    } catch (err) {
      console.warn(`[Reply Agent] Failed for email from ${email.from}: ${err.message}`);
    }
  }

  console.log(`\n✅ [Reply Agent] Done. Drafted ${drafts.length} replies.`);
  console.log(`   Review them in data/replies.json or re-run to see all drafts.`);

  if (drafts.length > 0) {
    console.log(`\n💡 To send a reply, copy the draft body from above and send from Gmail.`);
    console.log(`   Or run with --send-replies flag to send all drafts automatically.`);
  }

  return drafts;
}

// ── Classify an incoming email ───────────────────────────────
// Understanding what TYPE of reply it is lets us draft the
// right kind of response. A scheduling request needs different
// handling than a "tell me more about your experience" email.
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

// ── Draft a reply ────────────────────────────────────────────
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
- If scheduling: offer 2-3 time slots (use "flexible this week" as placeholder since you don't know Kunal's real calendar).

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

// ── Build context for how to reply based on email type ───────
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
