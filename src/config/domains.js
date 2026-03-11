// ─────────────────────────────────────────────────────────────
// COMPANY DOMAIN MAP
// Used by the Email Hunter module to resolve company names
// to their website domains for email discovery.
// ─────────────────────────────────────────────────────────────

export const companyDomains = {
  // ── TIER 1 ─────────────────────────────────────────────────
  'Simform':            'simform.com',
  'Radixweb':           'radixweb.com',
  'Bacancy Technology': 'bacancytechnology.com',
  'eSparkBiz':          'esparkbiz.com',
  'Thinkitive':         'thinkitive.com',
  'CrelioHealth':       'creliohealth.com',
  'Persistent Systems': 'persistent.com',
  'Parkar Digital':     'parkar.digital',
  'Cogoport':           'cogoport.com',
  'PubMatic':           'pubmatic.com',
  'Nuvama':             'nuvama.com',
  'Clover Infotech':    'cloverinfotech.com',
  'Quick Heal':         'quickheal.com',
  'Valuebound':         'valuebound.com',
  'Successive Digital': 'successive.tech',
  'Appinventiv':        'appinventiv.com',
  'Emorphis':           'emorphis.com',
  'EPAM Systems':       'epam.com',
  'Barclays':           'barclays.com',
  'Deutsche Bank':      'db.com',
  'METRO GSC':          'metroag.de',

  // ── TIER 2 ─────────────────────────────────────────────────
  'Juspay':             'juspay.in',
  'Razorpay':           'razorpay.com',
  'HDFC Tech':          'hdfcbank.com',
  'ICICI Tech':         'icicibank.com',
  'Infostretch':        'infostretch.com',
  'Tekdi Technologies': 'tekdi.net',
  'Systematix':         'systematixindia.com',
  'Capgemini':          'capgemini.com',
  'Hasura':             'hasura.io',

  // ── TIER 3 ─────────────────────────────────────────────────
  'Zoho':               'zohocorp.com',
  'Freshworks':         'freshworks.com',
  'Swiggy':             'swiggy.com',
  'Postman':            'postman.com',
};

/**
 * Resolve a company name to its website domain.
 * Uses fuzzy matching against the hardcoded map.
 */
export function resolveDomain(companyName) {
  // Exact match first
  if (companyDomains[companyName]) return companyDomains[companyName];

  // Fuzzy: check if company name contains any key (or vice versa)
  const lower = companyName.toLowerCase();
  for (const [name, domain] of Object.entries(companyDomains)) {
    if (lower.includes(name.toLowerCase()) || name.toLowerCase().includes(lower)) {
      return domain;
    }
  }

  // Last fallback: guess domain from company name
  // "Simform Technologies" → "simformtechnologies.com" (not great, but better than nothing)
  const guessed = lower.replace(/[^a-z0-9]/g, '') + '.com';
  return guessed;
}
