// ─────────────────────────────────────────────────────────────
// JOBS MODULE — APPLY
//
// For each high-scoring job:
//   1. Check emails.json for a verified HR email
//   2. If no verified email, fall back to AI-guessed generic
//   3. Generate a personalized cold email via Groq AI
//   4. Send or queue for review
//
// The AI is the ghostwriter — emails sound like Kunal wrote them.
// ─────────────────────────────────────────────────────────────

import Groq from 'groq-sdk';
import chalk from 'chalk';
import { getPendingJobs, saveApplication, updateJob, getEmailForCompany } from '../../tools/storage.js';
import { sendEmail } from '../../tools/emailer.js';
import { profile } from '../../config/profile.js';
import { targets } from '../../config/targets.js';
import 'dotenv/config';

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MIN_SCORE = parseInt(process.env.MIN_SCORE_TO_APPLY || '6');

export async function runApply({ autoSend = false } = {}) {
  console.log(chalk.cyan('\n✉️  [Apply] Generating applications...\n'));

  const pendingJobs = getPendingJobs(MIN_SCORE);

  if (!pendingJobs.length) {
    console.log('[Apply] No pending jobs above score threshold. Run scoring first.');
    return [];
  }

  console.log(`[Apply] ${pendingJobs.length} jobs qualify (score ≥ ${MIN_SCORE})\n`);

  const applications = [];

  for (const job of pendingJobs) {
    const targetCompany = targets.find(
      t => job.company.toLowerCase().includes(t.name.toLowerCase())
    );

    try {
      console.log(`[Apply] Writing email for ${job.company}...`);

      // ── Check emails.json for a real HR email ─────────────
      const huntedEmail = getEmailForCompany(job.company);
      let recipientOverride = null;

      if (huntedEmail && huntedEmail.confidence >= 70) {
        recipientOverride = huntedEmail.email;
        console.log(chalk.green(`  📧 Using verified HR: ${huntedEmail.personName || 'Unknown'} <${huntedEmail.email}>`));
      } else {
        console.log(chalk.yellow(`  ⚠️  No verified email. AI will guess recipient.`));
      }

      const email = await generateEmail(job, targetCompany);

      // Override recipient if we found a real HR email
      if (recipientOverride) {
        email.to = recipientOverride;
      }

      applications.push({
        jobId: job.id,
        company: job.company,
        role: job.title,
        email,
        score: job.score,
        sentAt: null,
      });

      console.log(`\n─────────────────────────────────`);
      console.log(`To: ${email.to}`);
      console.log(`Subject: ${email.subject}`);
      console.log(`\n${email.body}\n`);
      console.log(`─────────────────────────────────\n`);

      if (autoSend) {
        const result = await sendEmail(email);
        if (result.success) {
          updateJob(job.id, { applied: true, appliedAt: new Date().toISOString() });
          saveApplication({ ...applications[applications.length - 1], sentAt: new Date().toISOString() });
          console.log(chalk.green(`✅ Sent to ${job.company}`));
        } else {
          console.warn(`❌ Failed to send to ${job.company}: ${result.error}`);
        }
        await sleep(45000);
      }

      await sleep(1500);

    } catch (err) {
      console.warn(`[Apply] Failed for ${job.company}: ${err.message}`);
    }
  }

  console.log(chalk.green(`\n✅ [Apply] Done. Generated ${applications.length} emails.`));

  if (!autoSend) {
    console.log(`\n💡 Review the emails above and run with autoSend to send them.`);
    console.log(`   Or they're saved in data/applications.json for manual copy-paste.`);
  }

  return applications;
}

// ── Generate a personalized email ───────────────────────────
async function generateEmail(job, targetCompany) {
  const projectsToHighlight = job.highlightProjects?.length
    ? job.highlightProjects
    : inferProjectsToHighlight(job);

  const projectContext = projectsToHighlight.map(name => {
    const p = profile.projects.find(proj => proj.name.toLowerCase().includes(name.toLowerCase()));
    return p ? `${p.name}: ${p.description} (${p.tech.join(', ')})` : name;
  }).join('\n');

  const prompt = `
Write a cold email from Kunal to a recruiter/HR at ${job.company} for the role: "${job.title}".

── ABOUT KUNAL ──
${profile.summary}

Key integrations: ${profile.integrations.join(', ')}
Projects to highlight for THIS role:
${projectContext}

── JOB CONTEXT ──
Company: ${job.company}
Role: ${job.title}
Location: ${job.location}
AI insight on this job: ${job.suggestedAngle || 'Standard application'}
${job.description ? `Job description excerpt: ${job.description.slice(0, 800)}` : ''}
${targetCompany ? `This is a priority Tier ${targetCompany.tier} target company in the ${targetCompany.domain} domain.` : ''}

── EMAIL REQUIREMENTS ──
- Subject line: Short, specific. NOT generic like "Application for Developer Role"
- Length: 5–8 sentences max. Short paragraphs. No fluff.
- Tone: Direct, confident, professional. Written like a real human, not AI.
- Language: Simple English. No fancy words. No buzzwords.
- Personalization: Mention something specific about the company or the role.
- Highlight: ONE specific integration or project that's most relevant to THEM.
- CTA: Ask for a 15-minute call or invite them to check the portfolio.
- Sign-off: Include phone and portfolio link.

IMPORTANT: DO NOT use these words — "passionate", "leverage", "synergy", "excited to",
"I am writing to", "please find attached", "best practices", "innovative", "dynamic team"

Return ONLY a JSON object:
{
  "to": "<guess the recruiter email if known, else use hr@company.com or careers@company.com>",
  "subject": "<subject line>",
  "body": "<full email body as plain text, with newlines as \\n>"
}
  `.trim();

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_tokens: 800,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.4,
  });

  const raw = response.choices[0].message.content.trim();
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON in response');

  return JSON.parse(jsonMatch[0]);
}

function inferProjectsToHighlight(job) {
  const text = `${job.title} ${job.description} ${job.company}`.toLowerCase();

  if (text.includes('payment') || text.includes('stripe') || text.includes('fintech')) {
    return ['Restaurant SaaS Platform (Knovator)'];
  }
  if (text.includes('ai') || text.includes('llm') || text.includes('ml')) {
    return ['Stock Assist'];
  }
  if (text.includes('restaurant') || text.includes('pos') || text.includes('food')) {
    return ['Restaurant SaaS Platform (Knovator)'];
  }
  return ['Restaurant SaaS Platform (Knovator)'];
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}
