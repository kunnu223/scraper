// ─────────────────────────────────────────────────────────────
// YOUR PROFILE
// This is what the AI knows about you. Keep it updated.
// The more specific you are, the better the AI writes for you.
// ─────────────────────────────────────────────────────────────

export const profile = {
  name: "Kunal Kumawat",
  role: "MERN Stack Developer",
  experience: "2 years",
  experienceYears: 2,
  noticePeriod: "30 days",
  willingToRelocate: true,
  currentCompany: "Knovator Technologies, Surat",
  email: "kunalkumawat2200@gmail.com",
  phone: "+917869030091",
  portfolio: "https://portfolio-monorepo-frontend-two.vercel.app",

  // ── Core Skills ────────────────────────────────────────────
  // The AI uses this to match against job descriptions
  skills: [
    "React.js", "Next.js", "Node.js", "Express.js",
    "MongoDB", "TypeScript", "JavaScript (ES6+)",
    "REST APIs", "Tailwind CSS", "Git", "Docker (basics)"
  ],

  // ── Production Integrations ────────────────────────────────
  // These are your REAL differentiators — the AI will
  // highlight them whenever a job mentions payments, POS, etc.
  integrations: [
    "Stripe (payment processing)",
    "OloPay (restaurant payments)",
    "Toast POS (restaurant point-of-sale)",
    "Directus (headless CMS)",
    "SpendGo (loyalty platform)",
    "Punchh (loyalty & engagement)"
  ],

  // ── Domains ────────────────────────────────────────────────
  domains: ["Restaurant SaaS", "Healthcare", "Enterprise"],

  // ── Projects ───────────────────────────────────────────────
  projects: [
    {
      name: "Stock Assist",
      description: "Personal AI trading platform using Groq and Gemini APIs. Real-time stock analysis with AI-generated insights.",
      tech: ["React", "Node.js", "Groq API", "Gemini API"]
    },
    {
      name: "Restaurant SaaS Platform (Knovator)",
      description: "Full-stack restaurant management system with Stripe, OloPay, Toast POS integrations handling real payment flows.",
      tech: ["React", "Node.js", "MongoDB", "Stripe", "Toast POS"]
    }
  ],

  // ── Target Job ─────────────────────────────────────────────
  targetRole: "MERN Stack Developer",
  targetSalary: "8-8.5 LPA",          // Tell recruiters this
  internalFloor: "7.5 LPA",           // Never go below this

  // ── Preferred Locations ────────────────────────────────────
  locations: ["Pune", "Mumbai", "Ahmedabad", "Jaipur", "Indore", "Remote"],

  // ── Resume Summary ─────────────────────────────────────────
  // Used as base context when the AI generates applications
  summary: `2-year MERN Stack Developer at Knovator Technologies with hands-on 
production experience in React, Next.js, Node.js, and MongoDB. 
Built and shipped real integrations with Stripe, OloPay, and Toast POS 
in restaurant SaaS products used by real customers. 
Also built Stock Assist — a personal AI platform using Groq and Gemini APIs.
Looking for MERN roles at product companies in Pune, Mumbai, Ahmedabad, or Remote.`
};
