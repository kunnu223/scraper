# Job Agent v2 — Complete Project Documentation

> **Last Updated:** March 12, 2026
> **Version:** 2.0.0 — Modular Edition
> **Author:** Kunal Kumawat

---

## What This System Does

An autonomous AI-powered job search agent that finds, scores, and applies to relevant jobs — running from your laptop with free APIs only.

**Your Profile:**
- MERN Stack Developer, 2 years exp at Knovator Technologies
- Stack: React, Next.js, Node.js, Express, MongoDB, TypeScript
- Target: 8–8.5 LPA in Pune, Mumbai, Ahmedabad, Jaipur, Indore, or Remote
- Differentiators: Stripe/OloPay/Toast POS payment integrations in production

---

## Architecture

```
npm run dev → starts everything in one command

┌──────────────────┐          ┌───────────────────────┐
│   JOBS MODULE     │          │  EMAIL HUNTER MODULE   │
│                   │          │                        │
│  discover (scrape)│          │  hunt (find emails)    │
│  score (AI rank)  │          │  review (display)      │
│  apply (send)     │          │                        │
│  reply (inbox)    │          │                        │
└────────┬──────────┘          └──────────┬─────────────┘
         │                                │
         ▼ writes                         ▼ writes
    jobs.json ◄──── reads ────── emails.json
         │
         ▼
   Dashboard (localhost:3737)
   [Jobs Tab] [Email Hunter Tab]
```

---

## ✅ What's DONE (Working Now)

### Module Structure
- Two independent modules: Jobs + Email Hunter
- No cross-dependencies — shared data via JSON files only
- Single entry point: `npm run dev`

### Jobs Module (4 actions)

| Action | What It Does | Status |
|--------|-------------|--------|
| **Discover** | Scrapes LinkedIn, Naukri (HTML), Indeed India across 10 keyword variants × 8 locations × up to 10 pages. 7-day window. Fuzzy dedup. Relevance filter (India/Remote only, skip internships/5+ years). | ✅ Working |
| **Score** | AI scores each job 1-10 using Groq (Llama 3.3 70B). Returns: score, reason, which projects to highlight, red flags, suggested angle. | ✅ Working |
| **Apply** | Checks emails.json for verified HR email first. Falls back to AI-guessed recipient. Generates personalized cold email. Sends via Gmail SMTP. | ✅ Working (cold email only) |
| **Reply** | Scans Gmail inbox via IMAP. Detects bounced emails (12 patterns). Classifies recruiter replies. Drafts AI responses. | ✅ Working |

### Email Hunter Module (2 actions)

| Action | What It Does | Status |
|--------|-------------|--------|
| **Hunt** | 4-step waterfall: Hunter.io API → Apollo.io API → page scraping (/careers, /contact, /about) → MX record verification. Works without API keys. | ✅ Working (found 11 emails on first run) |
| **Review** | Console display grouped by company. Manual add/delete. | ✅ Working |

### Dashboard
- Two-tab interface (Jobs + Email Hunter)
- Premium dark mode with glassmorphism
- Job cards with score badges, filters (score/status/source)
- Email table with confidence bars, source badges, verified badges
- Add Email modal, delete button
- 8 REST API endpoints

### Data Layer
- Auto-migration on startup (backfills missing fields on old records)
- Fuzzy company name matching for email lookups
- Separate stats for each module

---

## ❌ What's NOT Done Yet

### 1. Company Follower Filter (20K+ minimum)
**Status:** NOT IMPLEMENTED

**Why it's hard:** LinkedIn doesn't show follower count in job search results. We need to scrape each company's LinkedIn page separately.

**Plan to implement:**
1. After discover finds unique companies, scrape `linkedin.com/company/{slug}/`
2. Extract follower count from page HTML
3. Filter out companies with < 20K followers
4. Cache company data so we don't re-scrape on every run

**Estimated complexity:** Medium — 1 extra HTTP request per unique company. Main risk is LinkedIn rate-limiting.

### 2. Auto-Apply to Job Portals (CRITICAL for 2000+ jobs)
**Status:** NOT IMPLEMENTED — This is the #1 priority for v3

**Current limitation:** The apply module only sends cold emails via Gmail. It does NOT click "Apply" or "Easy Apply" on LinkedIn/Naukri. If we find 2000 jobs, cold emailing all of them is not practical.

**What auto-apply needs to do:**

| Platform | Apply Method | Complexity |
|----------|-------------|-----------|
| LinkedIn Easy Apply | Click "Easy Apply" → fill form → attach resume → submit | 🔴 High |
| LinkedIn External Apply | Click "Apply" → redirect to company site → custom form | ❌ Too varied, skip for now |
| Naukri One-Click | Click "Apply" on job page (if profile is complete) | 🟡 Medium |
| Indeed Apply | Click "Apply now" → fill their form | 🟡 Medium |

**Technical requirements:**
- **Puppeteer** (headless Chrome) — to control a real browser
- **Login sessions** — save cookies so you don't re-login every time
- **Form detection** — identify input fields and fill them
- **CAPTCHA handling** — detect and pause for manual solving (or use 2captcha API)
- **Rate limiting** — don't apply to 100 jobs per minute (accounts get flagged)
- **Resume upload** — attach your PDF resume via file input
- **Error recovery** — retry failed applies, log which ones succeeded

**Proposed auto-apply flow:**
```
1. Filter jobs: score ≥ 7, not yet applied, not bounced, not skipped
2. Group by platform (LinkedIn / Naukri / Indeed)
3. For each platform:
   a. Launch Puppeteer browser
   b. Load saved cookies (or login if expired)
   c. For each job:
      - Navigate to job URL
      - Check if "Easy Apply" or "Apply" exists
      - Fill form fields (name, email, phone, resume)
      - Submit
      - Wait 30-60 seconds between applies
      - Mark as applied in jobs.json
   d. Save updated cookies
4. Summary: X applied, Y failed, Z skipped
```

**Estimated effort:** 2-3 days of development and testing

### 3. Cloudflare Bypass for Wellfound/Instahyre/Cutshort
**Status:** NOT IMPLEMENTED

These platforms block basic HTTP requests with Cloudflare 403. Once we add Puppeteer for auto-apply, we can reuse it to scrape these platforms too.

---

## How To Run

### One command (recommended)
```bash
npm run dev
```
Starts dashboard + runs entire pipeline (discover → score → apply).

### Individual commands
```bash
npm run discover          # Scrape all platforms
npm run score             # AI score unscored jobs
npm run apply             # Generate + send cold emails
npm run reply             # Check inbox for bounces + replies
npm run full              # discover → score → apply
npm run stats             # Show pipeline stats
npm run hunt              # Hunt emails for all companies
npm run hunt:review       # Show all found emails
npm run dashboard         # Dashboard only (no pipeline)
```

### Advanced CLI
```bash
node index.js --module emails --action hunt --company "Simform"
node index.js --module emails --action add --company "X" --email "hr@x.com"
```

---

## File Structure

```
d:\scraper\
├── index.js                    ← CLI router + dev mode
├── server.js                   ← Dashboard API server
├── package.json                ← v2.0.0
├── .env                        ← Secrets
├── PROJECT_DOCUMENTATION.md    ← This file
│
├── data/
│   ├── jobs.json               ← Scraped + scored jobs
│   ├── emails.json             ← Hunted HR emails
│   ├── applications.json       ← Sent applications log
│   └── replies.json            ← Recruiter replies
│
├── public/                     ← Dashboard frontend
│   ├── index.html
│   ├── style.css
│   └── app.js
│
└── src/
    ├── config/
    │   ├── profile.js          ← Your profile
    │   ├── targets.js          ← 34 target companies
    │   └── domains.js          ← Company → domain map
    │
    ├── tools/
    │   ├── storage.js          ← JSON DB + migration
    │   ├── scraper.js          ← Multi-platform scraper
    │   ├── hunter.js           ← Email discovery waterfall
    │   └── emailer.js          ← SMTP send + IMAP read
    │
    └── modules/
        ├── jobs/
        │   ├── discover.js     ← Scrape → dedup → filter → save
        │   ├── score.js        ← AI scoring
        │   ├── apply.js        ← Cold email generation + sending
        │   └── reply.js        ← Bounce detection + reply drafts
        │
        └── emails/
            ├── hunt.js         ← Email hunting orchestrator
            └── review.js       ← Display + manual ops
```

---

## Data Schemas

### jobs.json
```json
{
  "id": "linkedin-1773170980966-2oor5",
  "source": "linkedin",
  "title": "MERN Stack Developer",
  "company": "Simform",
  "location": "Pune, Maharashtra, India",
  "url": "https://linkedin.com/jobs/view/...",
  "description": "",
  "salary": null,
  "score": 8,
  "scoreReason": "Strong tech stack overlap...",
  "highlightProjects": ["Stock Assist"],
  "redFlags": [],
  "suggestedAngle": "Emphasize payment integrations",
  "applied": false,
  "appliedAt": null,
  "bounced": false,
  "skipped": false,
  "manuallyApproved": false,
  "scrapedAt": "2026-03-10T19:29:40.968Z"
}
```

### emails.json
```json
{
  "id": "email-1773253880666-16m9e",
  "company": "Simform",
  "domain": "simform.com",
  "email": "hr@simform.com",
  "personName": "Priya Sharma",
  "personTitle": "HR Manager",
  "source": "page-scrape",
  "confidence": 90,
  "verified": true,
  "verifyReason": "MX records found",
  "manuallyAdded": false,
  "huntedAt": "2026-03-11T18:31:20.666Z"
}
```

---

## Environment Variables

```env
# Required
GROQ_API_KEY=gsk_...              # Free at console.groq.com
GMAIL_USER=your@gmail.com
GMAIL_APP_PASSWORD=xxxx            # Google App Password (not regular password)
IMAP_HOST=imap.gmail.com
IMAP_PORT=993
MIN_SCORE_TO_APPLY=6
TARGET_SALARY=8-8.5 LPA

# Optional (Email Hunter works without these)
HUNTER_API_KEY=                    # hunter.io — 25 free/month
APOLLO_API_KEY=                    # apollo.io — 10K free credits
```

---

## Known Issues

| Issue | Impact | Fix Planned |
|-------|--------|-------------|
| Wellfound/Instahyre/Cutshort blocked (Cloudflare 403) | ~0 jobs from these platforms | Puppeteer in v3 |
| No 20K follower filter | Some small/irrelevant companies slip through | Company page scraping in v3 |
| No auto-apply | Can't scale to 2000+ job applications | Puppeteer auto-apply in v3 (CRITICAL) |
| Naukri/Indeed HTML may change | Scrapers could break if they redesign | LD+JSON parsing as fallback |
| LinkedIn rate limits | 429 errors after many requests | Delays + next-location fallback |
| Cold email only (not portal apply) | Lower response rate than direct portal applications | Auto-apply in v3 |

---

## Roadmap

### v2.0 — Current ✅
- [x] Modular structure (Jobs + Email Hunter)
- [x] CLI router + single `npm run dev` command
- [x] Two-tab dashboard (Jobs + Email Hunter)
- [x] High-volume scraper (LinkedIn + Naukri HTML + Indeed)
- [x] 10 keyword variants, 7-day window
- [x] AI scoring with Groq
- [x] Email Hunter with 4-step waterfall
- [x] Bounce detection
- [x] Fuzzy deduplication
- [x] Cross-module integration
- [x] Data migration for existing records

### v3.0 — Next Sprint (PRIORITY) 🔜
- [ ] **Auto-apply to LinkedIn Easy Apply** (Puppeteer)
- [ ] **Auto-apply to Naukri** (Puppeteer)
- [ ] **20K+ follower filter** (scrape company pages)
- [ ] Puppeteer for Cloudflare bypass (Wellfound, Instahyre)
- [ ] Login session management (cookie persistence)
- [ ] CAPTCHA detection + manual solve pause
- [ ] Apply rate limiting (30-60s gap)

### v4.0 — Future
- [ ] Auto follow-up (re-ping after 5 days of silence)
- [ ] Resume tailoring per job (AI rewrites for each application)
- [ ] Indeed auto-apply
- [ ] Cron-based daily scheduling
- [ ] CSV export from dashboard
- [ ] Retry queue for failed scrapes
- [ ] Interview prep module

---

*This is the single source of truth for the Job Agent project.*