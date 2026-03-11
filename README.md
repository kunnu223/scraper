# Job Agent 🤖 — Free Version

**An autonomous AI agent that finds, scores, applies to, and replies to jobs — completely free.**

Built for Mission Job Switch. Stack: Node.js + Groq API (free) + Llama 3.3 70B.

**Cost: ₹0. Forever.**

---

## What It Does

The agent runs a 4-stage pipeline automatically:

```
Discovery Agent → Scoring Agent → Application Agent → Reply Agent
   (scraping)       (AI ranking)     (email writing)   (inbox handling)
```

**Discovery:** Scrapes LinkedIn, Naukri, and Wellfound every morning for MERN/React/Node roles in Pune, Mumbai, Ahmedabad, Jaipur, Indore, and Remote. Also checks Tier 1 company career pages directly.

**Scoring:** Sends each job description + your profile to Llama 3.3 70B (via Groq, free). Gets back a 1–10 fit score, the reason, which of your projects to highlight, and any red flags. You wake up to a ranked shortlist, not 50 raw listings.

**Application:** For jobs scoring 6+, generates a personalized email in simple, direct English. Picks context intelligently: payment/POS roles get your OloPay/Toast angle; AI-adjacent roles lead with Stock Assist.

**Replies:** At 7 PM daily, reads your inbox, classifies recruiter replies, and drafts responses for your review.

---

## Why Groq?

Groq runs open-source models (Llama 3.3 70B, Mixtral) on specialized hardware. Responses come back in 1-2 seconds, and the free tier gives you 14,400 requests per day. You likely already have a Groq account from Stock Assist.

---

## Setup (15 minutes)

### Step 1 — Install dependencies
```bash
npm install
```

### Step 2 — Get your free Groq API key
Go to **console.groq.com** → API Keys → Create key. Free, no credit card needed.

### Step 3 — Configure your environment
```bash
cp .env.example .env
```

Open `.env` and fill in:
- `GROQ_API_KEY` — from console.groq.com (free)
- `GMAIL_USER` — kunalkumawat2200@gmail.com
- `GMAIL_APP_PASSWORD` — NOT your real password. Google Account → Security → App Passwords → Create one called "Job Agent"

### Step 4 — Review your profile
Open `src/config/profile.js` — this is what the AI knows about you.

### Step 5 — Run it
```bash
npm start                          # Full pipeline (generates drafts, doesn't auto-send)
node index.js --mode discover      # Only scrape new jobs
node index.js --mode score         # Score unscored jobs with AI
node index.js --mode apply         # Generate application emails
node index.js --mode reply         # Check inbox + draft recruiter replies
node index.js --mode stats         # Show pipeline stats
node index.js --schedule           # Run as background daemon (fully automated)
```

---

## Automated Schedule (daemon mode)

| Time      | Days        | What runs                             |
|-----------|-------------|---------------------------------------|
| 7:30 AM   | Mon-Fri     | Discover new jobs + AI scoring        |
| 10:30 AM  | Tue/Wed/Thu | Generate application emails           |
| 7:00 PM   | Daily       | Check inbox + draft recruiter replies |

---

## Cost Breakdown

| Component        | Cost   |
|------------------|--------|
| Groq API (Llama) | Free   |
| Gmail SMTP/IMAP  | Free   |
| Scraping         | Free   |
| Local JSON DB    | Free   |
| Cron scheduler   | Free   |
| **Total**        | **0**  |
