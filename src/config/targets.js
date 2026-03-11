// ─────────────────────────────────────────────────────────────
// TARGET COMPANIES — Mission Job Switch
// Tier 1 = high priority, Tier 2 = medium, Tier 3 = stretch
// The scraper and outreach agent will prioritize by tier.
// ─────────────────────────────────────────────────────────────

export const targets = [
  // ── TIER 1 ─────────────────────────────────────────────────
  // Product companies with strong engineering culture
  { name: "Simform",             tier: 1, city: "Ahmedabad", domain: "product-services" },
  { name: "Radixweb",            tier: 1, city: "Ahmedabad", domain: "product-services" },
  { name: "Bacancy Technology",  tier: 1, city: "Ahmedabad", domain: "product-services" },
  { name: "eSparkBiz",           tier: 1, city: "Ahmedabad", domain: "product-services" },
  { name: "Thinkitive",          tier: 1, city: "Pune",       domain: "healthcare-tech" },
  { name: "CrelioHealth",        tier: 1, city: "Pune",       domain: "healthcare-tech" },
  { name: "Persistent Systems",  tier: 1, city: "Pune",       domain: "enterprise" },
  { name: "Parkar Digital",      tier: 1, city: "Pune",       domain: "digital-services" },
  { name: "Cogoport",            tier: 1, city: "Mumbai",     domain: "logistics-tech" },
  { name: "PubMatic",            tier: 1, city: "Pune",       domain: "adtech" },
  { name: "Nuvama",              tier: 1, city: "Mumbai",     domain: "fintech" },
  { name: "Clover Infotech",     tier: 1, city: "Mumbai",     domain: "enterprise" },
  { name: "Quick Heal",          tier: 1, city: "Pune",       domain: "cybersecurity" },
  { name: "Valuebound",          tier: 1, city: "Remote",     domain: "digital-services" },
  { name: "Successive Digital",  tier: 1, city: "Remote",     domain: "digital-services" },
  { name: "Appinventiv",         tier: 1, city: "Remote",     domain: "app-development" },
  { name: "Emorphis",            tier: 1, city: "Indore",     domain: "digital-services" },
  { name: "EPAM Systems",        tier: 1, city: "Remote",     domain: "enterprise" },
  { name: "Barclays",            tier: 1, city: "Pune",       domain: "banking-tech" },
  { name: "Deutsche Bank",       tier: 1, city: "Pune",       domain: "banking-tech" },
  { name: "METRO GSC",           tier: 1, city: "Pune",       domain: "retail-tech" },

  // ── TIER 2 ─────────────────────────────────────────────────
  { name: "Juspay",              tier: 2, city: "Remote",     domain: "payments" },
  { name: "Razorpay",            tier: 2, city: "Remote",     domain: "payments" },
  { name: "HDFC Tech",           tier: 2, city: "Mumbai",     domain: "banking-tech" },
  { name: "ICICI Tech",          tier: 2, city: "Mumbai",     domain: "banking-tech" },
  { name: "Infostretch",         tier: 2, city: "Ahmedabad",  domain: "digital-services" },
  { name: "Tekdi Technologies",  tier: 2, city: "Pune",       domain: "digital-services" },
  { name: "Systematix",          tier: 2, city: "Ahmedabad",  domain: "product-services" },
  { name: "Capgemini",           tier: 2, city: "Pune",       domain: "enterprise" },
  { name: "Hasura",              tier: 2, city: "Remote",     domain: "developer-tools" },

  // ── TIER 3 ─────────────────────────────────────────────────
  { name: "Zoho",                tier: 3, city: "Remote",     domain: "saas" },
  { name: "Freshworks",          tier: 3, city: "Remote",     domain: "saas" },
  { name: "Swiggy",              tier: 3, city: "Remote",     domain: "food-tech" },
  { name: "Postman",             tier: 3, city: "Remote",     domain: "developer-tools" },
];

// ── Domains where Kunal's payment integrations are a superpower
export const highValueDomains = ["fintech", "payments", "restaurant-saas", "healthcare-tech"];
