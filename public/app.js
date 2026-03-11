// ─────────────────────────────────────────────────────────────
// DASHBOARD — Frontend App
//
// Two-tab dashboard:
//   Jobs tab:   Job pipeline view with filters
//   Emails tab: Email hunter results with table
// ─────────────────────────────────────────────────────────────

// ── DOM Elements ─────────────────────────────────────────────
const jobsGrid = document.getElementById('jobsGrid');
const statsBar = document.getElementById('statsBar');
const scoreFilter = document.getElementById('scoreFilter');
const statusFilter = document.getElementById('statusFilter');
const sourceFilter = document.getElementById('sourceFilter');
const emailStatsBar = document.getElementById('emailStatsBar');
const emailTableBody = document.getElementById('emailTableBody');
const addEmailModal = document.getElementById('addEmailModal');

let allJobs = [];
let allEmails = [];

// ═══════════════════════════════════════════════════════════
// TAB SWITCHING
// ═══════════════════════════════════════════════════════════

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;

    // Toggle active states
    document.querySelectorAll('.tab-content').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

    document.getElementById(`${tab}Section`).classList.add('active');
    btn.classList.add('active');

    // Load tab data
    if (tab === 'emails') {
      loadEmails();
    } else {
      loadJobs();
    }
  });
});

// ═══════════════════════════════════════════════════════════
// JOBS TAB
// ═══════════════════════════════════════════════════════════

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const diff = Math.floor((new Date() - new Date(dateStr)) / 86400000);
  if (diff === 0) return 'Today';
  return diff === 1 ? 'Yesterday' : `${diff}d ago`;
};

const renderJobStats = (stats) => {
  statsBar.innerHTML = `
    <div class="stat-item">
      <div class="val">${stats.totalScraped}</div>
      <div class="label">Found</div>
    </div>
    <div class="stat-item">
      <div class="val">${stats.totalScored}</div>
      <div class="label">Scored</div>
    </div>
    <div class="stat-item">
      <div class="val">${stats.highFit}</div>
      <div class="label">High Fit</div>
    </div>
    <div class="stat-item">
      <div class="val">${stats.applied}</div>
      <div class="label">Applied</div>
    </div>
  `;
};

const handleSkip = async (jobId) => {
  const btn = document.getElementById(`skip-${jobId}`);
  btn.innerHTML = 'Skipping...';
  try {
    const res = await fetch(`/api/jobs/${jobId}/skip`, { method: 'POST' });
    if (res.ok) {
      allJobs.find(j => j.id === jobId).skipped = true;
      renderJobs();
    }
  } catch (err) {
    console.error(err);
    btn.innerHTML = 'Skip';
  }
};

const handleApply = async (jobId) => {
  const btn = document.getElementById(`apply-${jobId}`);
  btn.innerHTML = 'Approving...';
  btn.style.opacity = '0.5';
  try {
    const res = await fetch(`/api/jobs/${jobId}/apply`, { method: 'POST' });
    if (res.ok) {
      allJobs.find(j => j.id === jobId).manuallyApproved = true;
      renderJobs();
    }
  } catch (err) {
    console.error(err);
    btn.innerHTML = 'Approve Match';
    btn.style.opacity = '1';
  }
};

const createJobCard = (job) => {
  const hasScore = job.score !== null && job.score !== undefined;
  const isHigh = hasScore && job.score >= 7;
  const scoreClass = !hasScore ? 'med' : (isHigh ? 'high' : (job.score >= 5 ? 'med' : 'low'));
  const uiStatusClass = job.bounced ? 'bounced' : (job.skipped ? 'skipped' : (job.applied ? 'applied' : ''));
  const scoreLabel = hasScore ? `${job.score}/10` : '—';

  const applyBtnHtml = job.applied
    ? `<button class="btn btn-apply" disabled>Already Applied</button>`
    : (job.manuallyApproved
      ? `<button class="btn btn-apply" disabled>Approved ✓</button>`
      : `<button class="btn btn-apply" id="apply-${job.id}" onclick="handleApply('${job.id}')">Approve Match</button>`
    );

  const skipBtnHtml = job.applied || job.skipped || job.manuallyApproved || job.bounced ? '' :
    `<button class="btn btn-skip" id="skip-${job.id}" onclick="handleSkip('${job.id}')">Skip</button>`;

  const bouncedBadge = job.bounced ? '<span style="color:var(--score-low);font-size:0.75rem;">💥 Bounced</span>' : '';

  return `
    <div class="job-card ${uiStatusClass}">
      <div class="card-header">
        <div>
          <div class="company">${job.company}</div>
          <div class="title">${job.title}</div>
        </div>
        <div class="score-badge ${scoreClass}">${scoreLabel}</div>
      </div>

      <div class="meta">
        <span>📍 ${job.location || 'Remote'}</span>
        <span>${formatDate(job.scrapedAt)}</span>
        <span>${job.source}</span>
        ${bouncedBadge}
      </div>

      <div class="reason">
        "${job.scoreReason || 'No AI analysis yet.'}"
      </div>

      <div class="actions">
        ${skipBtnHtml}
        ${applyBtnHtml}
        ${job.url ? `<a href="${job.url}" target="_blank" class="btn btn-view">View JD</a>` : ''}
      </div>
    </div>
  `;
};

const renderJobs = () => {
  const minScore = parseInt(scoreFilter.value, 10);
  const status = statusFilter.value;
  const source = sourceFilter.value;

  const filtered = allJobs.filter(job => {
    const hasScore = job.score !== null && job.score !== undefined;
    if (minScore > 0 && (!hasScore || job.score < minScore)) return false;

    if (status === 'pending' && (job.applied || job.skipped || job.bounced)) return false;
    if (status === 'applied' && !job.applied) return false;
    if (status === 'skipped' && !job.skipped) return false;
    if (status === 'bounced' && !job.bounced) return false;

    if (source !== 'all' && job.source !== source) return false;

    return true;
  });

  if (filtered.length === 0) {
    jobsGrid.innerHTML = `<div class="loading">No jobs match the current filters.</div>`;
  } else {
    jobsGrid.innerHTML = filtered.map(createJobCard).join('');
  }
};

const loadJobs = async () => {
  try {
    const statsRes = await fetch('/api/stats');
    const stats = await statsRes.json();
    renderJobStats(stats);

    const jobsRes = await fetch('/api/jobs');
    allJobs = await jobsRes.json();
    renderJobs();
  } catch (err) {
    jobsGrid.innerHTML = `<div class="loading" style="color:var(--score-low)">Failed to load data. Is the server running?</div>`;
  }
};

// ═══════════════════════════════════════════════════════════
// EMAIL HUNTER TAB
// ═══════════════════════════════════════════════════════════

const renderEmailStats = (stats) => {
  emailStatsBar.innerHTML = `
    <div class="email-stat-card">
      <div class="val">${stats.totalCompanies}</div>
      <div class="label">Companies Hunted</div>
    </div>
    <div class="email-stat-card">
      <div class="val">${stats.totalEmails}</div>
      <div class="label">Emails Found</div>
    </div>
    <div class="email-stat-card">
      <div class="val">${stats.verified}</div>
      <div class="label">Verified (MX)</div>
    </div>
    <div class="email-stat-card">
      <div class="val">${stats.highConfidence}</div>
      <div class="label">High Confidence</div>
    </div>
  `;
};

const getConfidenceColor = (confidence) => {
  if (confidence >= 70) return 'var(--accent-green)';
  if (confidence >= 40) return 'var(--score-med)';
  return 'var(--score-low)';
};

const renderEmailTable = () => {
  if (allEmails.length === 0) {
    emailTableBody.innerHTML = `<tr><td colspan="8" class="loading">No emails found yet. Run: node index.js --module emails --action hunt</td></tr>`;
    return;
  }

  emailTableBody.innerHTML = allEmails.map(e => {
    const verifiedBadge = e.verified
      ? '<span class="badge badge-verified">✅ Verified</span>'
      : '<span class="badge badge-unverified">❌ Unverified</span>';

    const confColor = getConfidenceColor(e.confidence);
    const confWidth = Math.min(e.confidence, 100);

    return `
      <tr>
        <td><strong>${e.company}</strong></td>
        <td><span class="email-addr">${e.email}</span></td>
        <td>${e.personName || '<span style="color:var(--text-dim)">—</span>'}</td>
        <td>${e.personTitle || '<span style="color:var(--text-dim)">—</span>'}</td>
        <td><span class="badge badge-source">${e.source}</span></td>
        <td>
          <div class="confidence-bar">
            <div class="bar"><div class="fill" style="width:${confWidth}%;background:${confColor}"></div></div>
            <span style="color:${confColor}">${e.confidence}%</span>
          </div>
        </td>
        <td>${verifiedBadge}</td>
        <td>
          <button class="btn btn-danger" style="flex:none;padding:0.3rem 0.6rem;font-size:0.75rem;" onclick="deleteEmailRecord('${e.id}')">
            Delete
          </button>
        </td>
      </tr>
    `;
  }).join('');
};

const loadEmails = async () => {
  try {
    const statsRes = await fetch('/api/emails/stats');
    const stats = await statsRes.json();
    renderEmailStats(stats);

    const emailsRes = await fetch('/api/emails');
    allEmails = await emailsRes.json();
    renderEmailTable();
  } catch (err) {
    emailTableBody.innerHTML = `<tr><td colspan="8" class="loading" style="color:var(--score-low)">Failed to load emails.</td></tr>`;
  }
};

// ── Delete an email record ──────────────────────────────────
const deleteEmailRecord = async (emailId) => {
  if (!confirm('Delete this email record?')) return;
  try {
    const res = await fetch(`/api/emails/${emailId}`, { method: 'DELETE' });
    if (res.ok) {
      allEmails = allEmails.filter(e => e.id !== emailId);
      renderEmailTable();
      loadEmails(); // Refresh stats
    }
  } catch (err) {
    console.error(err);
  }
};

// ── Add Email Modal ─────────────────────────────────────────
function openAddEmailModal() {
  addEmailModal.classList.add('visible');
}

function closeAddEmailModal() {
  addEmailModal.classList.remove('visible');
  document.getElementById('modalCompany').value = '';
  document.getElementById('modalEmail').value = '';
  document.getElementById('modalPerson').value = '';
  document.getElementById('modalTitle').value = '';
}

async function submitAddEmail() {
  const company = document.getElementById('modalCompany').value.trim();
  const email = document.getElementById('modalEmail').value.trim();
  const personName = document.getElementById('modalPerson').value.trim();
  const personTitle = document.getElementById('modalTitle').value.trim();

  if (!company || !email) {
    alert('Company and Email are required.');
    return;
  }

  try {
    const res = await fetch('/api/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ company, email, personName: personName || null, personTitle: personTitle || null }),
    });

    if (res.ok) {
      closeAddEmailModal();
      loadEmails();
    } else {
      const err = await res.json();
      alert(`Failed: ${err.error}`);
    }
  } catch (err) {
    console.error(err);
    alert('Failed to add email.');
  }
}

// Close modal on overlay click
addEmailModal.addEventListener('click', (e) => {
  if (e.target === addEmailModal) closeAddEmailModal();
});

// ═══════════════════════════════════════════════════════════
// FILTER LISTENERS + INIT
// ═══════════════════════════════════════════════════════════

scoreFilter.addEventListener('change', renderJobs);
statusFilter.addEventListener('change', renderJobs);
sourceFilter.addEventListener('change', renderJobs);

// Initial load — jobs tab
loadJobs();
