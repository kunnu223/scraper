// ─────────────────────────────────────────────────────────────
// JOBS MODULE — SCORE
//
// Sends each unscored job + candidate profile to Groq AI.
// Returns: score (1-10), reason, highlight projects, red flags.
//
// FREE: Uses Groq API (Llama 3.3 70B) — 14,400 req/day.
// ─────────────────────────────────────────────────────────────

import Groq from 'groq-sdk';
import chalk from 'chalk';
import { getJobs, updateJob } from '../../tools/storage.js';
import { profile } from '../../config/profile.js';
import 'dotenv/config';

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function runScore() {
  console.log(chalk.cyan('\n🧠 [Score] Starting AI evaluation...\n'));

  const jobs = getJobs().filter(j => j.score === null);

  if (!jobs.length) {
    console.log('[Score] No new jobs to score. Run discover first.');
    return { scored: 0, skipped: 0, topCount: 0 };
  }

  console.log(`[Score] Found ${jobs.length} unscored jobs. Processing...\n`);

  let scored = 0;
  let skipped = 0;

  for (const job of jobs) {
    try {
      const result = await scoreJob(job);

      updateJob(job.id, {
        score: result.score,
        scoreReason: result.reason,
        highlightProjects: result.highlightProjects,
        redFlags: result.redFlags,
        suggestedAngle: result.suggestedAngle,
      });

      const bar = '█'.repeat(result.score) + '░'.repeat(10 - result.score);
      const emoji = result.score >= 8 ? '🔥' : result.score >= 6 ? '✅' : '⚠️';
      console.log(`${emoji} [${bar}] ${result.score}/10 — ${job.company}: ${job.title}`);
      if (result.highlightProjects.length) {
        console.log(`   💡 Highlight: ${result.highlightProjects.join(', ')}`);
      }
      if (result.redFlags.length) {
        console.log(`   ⛔ Flags: ${result.redFlags.join(', ')}`);
      }

      scored++;
      await sleep(1000);

    } catch (err) {
      console.warn(`[Score] Failed for ${job.company}: ${err.message}`);
      skipped++;
    }
  }

  console.log(chalk.green(`\n✅ [Score] Done. Scored: ${scored}, Skipped: ${skipped}`));
  console.log('\n📊 Top picks (score ≥ 7):');

  const topJobs = getJobs()
    .filter(j => j.score >= 7 && !j.applied)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  topJobs.forEach((job, i) => {
    console.log(`  ${i + 1}. [${job.score}/10] ${job.company} — ${job.title} (${job.location})`);
    console.log(`     ${job.scoreReason}`);
  });

  return { scored, skipped, topCount: topJobs.length };
}

// ── Score a single job using Groq AI ────────────────────────
async function scoreJob(job) {
  const profileSummary = `
Candidate: ${profile.name}
Role: ${profile.role} with ${profile.experience} experience
Current company: ${profile.currentCompany}
Skills: ${profile.skills.join(', ')}
Notable integrations: ${profile.integrations.join(', ')}
Projects: ${profile.projects.map(p => `${p.name} (${p.tech.join(', ')})`).join('; ')}
Target salary: ${profile.targetSalary}
Target locations: ${profile.locations.join(', ')}
  `.trim();

  const prompt = `
You are an expert tech recruiter. Evaluate how well this candidate fits this job.

── CANDIDATE PROFILE ──
${profileSummary}

── JOB ──
Title: ${job.title}
Company: ${job.company}
Location: ${job.location}
${job.salary ? `Salary: ${job.salary}` : ''}
Description: ${job.description ? job.description.slice(0, 1500) : 'Not available — evaluate based on title and company only'}

── TASK ──
Return ONLY a JSON object (no markdown, no explanation) with exactly these fields:
{
  "score": <integer 1-10>,
  "reason": "<one sentence explaining the score>",
  "highlightProjects": ["<project name>", ...],
  "redFlags": ["<flag>", ...],
  "suggestedAngle": "<one sentence on how to position the application>"
}

Scoring guide:
- 9-10: Perfect match, candidate should apply immediately
- 7-8: Strong match, worth applying
- 5-6: Partial match, apply only if pipeline is thin
- 1-4: Poor match, skip (use this for bad locations or excessive experience requirements)

Consider: tech stack overlap, seniority level, location fit, domain relevance.
CRITICAL: If the job requires > 4 years experience, score it 1-4.
CRITICAL: If the job is NOT remote and NOT in one of the target locations, score it 1-4.
  `.trim();

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_tokens: 500,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
  });

  const raw = response.choices[0].message.content.trim();
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON in response');

  return JSON.parse(jsonMatch[0]);
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}
