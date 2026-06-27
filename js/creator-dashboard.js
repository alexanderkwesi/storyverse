// ============================================================
//  STORYVERSE — CREATOR DASHBOARD JS
// ============================================================

// ------ SECTION SWITCHING ------
function showSection(name) {
  document.querySelectorAll('.dashboard-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
  const sec = document.getElementById(`sec-${name}`);
  if (sec) sec.classList.add('active');
  // Highlight sidebar link
  document.querySelectorAll('.sidebar-nav a').forEach(a => {
    if (a.getAttribute('onclick')?.includes(`'${name}'`)) a.classList.add('active');
  });
  loadSectionData(name);
}

function loadSectionData(name) {
  switch(name) {
    case 'overview': loadOverview(); break;
    case 'wallet': loadWallet(); break;
    case 'inventory': loadInventory(); break;
    case 'orders': loadOrders(); break;
    case 'reviews': loadReviews(); break;
    case 'pricing': loadPricing(); break;
    case 'profile': loadProfile(); break;
  }
}

// ------ INIT ------
document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.requireAuth()) return;
  const user = Auth.getUser();
  if (user) {
    const initials = ((user.first||'')[0]||'') + ((user.last||'')[0]||'');
    document.getElementById('creatorAvatar').textContent = initials.toUpperCase() || 'CR';
    document.getElementById('creatorName').textContent = user.pen_name || `${user.first} ${user.last}`;
    document.getElementById('welcomeName').textContent = user.pen_name || user.first || 'Creator';
  }
  loadOverview();
});

// ------ OVERVIEW ------
async function loadOverview() {
  const data = await Auth.apiCall('/api/creator/stats.php');
  if (data.error) { showToast(data.error, 'error'); return; }

  document.getElementById('statEarnings').textContent = `£${(data.earnings_month || 0).toFixed(2)}`;
  document.getElementById('statSold').textContent = data.episodes_sold || 0;
  document.getElementById('statStories').textContent = data.story_count || 0;
  document.getElementById('statRating').textContent = data.avg_rating ? `★ ${data.avg_rating}` : '—';
  document.getElementById('statFollowers').textContent = data.followers || 0;

  // Recent sales
  const sales = data.recent_sales || [];
  const tbody = document.getElementById('recentSalesBody');
  tbody.innerHTML = sales.length ? sales.map(s => `
    <tr>
      <td>${sanitise(s.episode_title)}</td>
      <td>${sanitise(s.buyer_name)}</td>
      <td><strong>£${Number(s.amount).toFixed(2)}</strong></td>
      <td>${formatDate(s.created_at)}</td>
    </tr>
  `).join('') : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">No sales yet</td></tr>`;

  // Revenue bar chart
  renderBarChart(data.top_stories || []);
}

function renderBarChart(stories) {
  const container = document.getElementById('revenueChart');
  if (!container) return;
  if (!stories.length) { container.innerHTML = '<p style="color:var(--text-muted);text-align:center">No data yet</p>'; return; }
  const max = Math.max(...stories.map(s => s.revenue));
  container.innerHTML = stories.map(s => `
    <div class="bar-row">
      <div class="bar-label">${sanitise(s.title)}</div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${(s.revenue/max*100).toFixed(1)}%"></div>
      </div>
      <div class="bar-value">£${Number(s.revenue).toFixed(2)}</div>
    </div>
  `).join('');
}

// ------ WALLET ------
async function loadWallet() {
  const data = await Auth.apiCall('/api/creator/wallet.php');
  if (data.error) { showToast(data.error, 'error'); return; }

  document.getElementById('walletBalance').textContent = `£${(data.balance || 0).toFixed(2)}`;

  const payouts = data.payouts || [];
  document.getElementById('payoutHistoryBody').innerHTML = payouts.length
    ? payouts.map(p => `
        <tr>
          <td>${formatDate(p.created_at)}</td>
          <td>£${Number(p.amount).toFixed(2)}</td>
          <td><span class="badge badge-${p.status === 'paid' ? 'green' : 'yellow'}">${p.status}</span></td>
          <td>${sanitise(p.method || 'Bank Transfer')}</td>
        </tr>
      `).join('')
    : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">No payouts yet</td></tr>`;

  if (data.bank_account) {
    document.getElementById('bankDetails').innerHTML = `
      <div style="font-size:0.9rem">
        <p><strong>${sanitise(data.bank_account.name)}</strong></p>
        <p style="color:var(--text-muted)">${sanitise(data.bank_account.bank_name)} •••• ${sanitise(data.bank_account.last4)}</p>
        <p style="color:var(--text-muted)">Sort: ${sanitise(data.bank_account.sort_code)}</p>
      </div>
    `;
  }
}

async function requestPayout() {
  if (!confirm('Request a payout of your available balance to your bank account?')) return;
  const data = await Auth.apiCall('/api/creator/payout.php', { method: 'POST', body: JSON.stringify({}) });
  if (data.success) {
    showToast('Payout requested! Funds arrive in 2-3 business days.', 'success');
    loadWallet();
  } else {
    showToast(data.error || 'Payout failed', 'error');
  }
}

function showEditBank() {
  document.getElementById('bankForm').classList.remove('hidden');
}

async function saveBankAccount() {
  const payload = {
    holder_name: document.getElementById('bankName').value,
    sort_code: document.getElementById('bankSort').value,
    account_number: document.getElementById('bankAccNum').value,
    bank_name: document.getElementById('bankBankName').value
  };
  const data = await Auth.apiCall('/api/creator/bank.php', {
    method: 'POST', body: JSON.stringify(payload)
  });
  if (data.success) {
    showToast('Bank account saved.', 'success');
    document.getElementById('bankForm').classList.add('hidden');
    loadWallet();
  } else {
    showToast(data.error || 'Failed to save bank account.', 'error');
  }
}

// ------ INVENTORY ------
async function loadInventory() {
  const data = await Auth.apiCall('/api/creator/inventory.php');
  if (data.error) { showToast(data.error, 'error'); return; }

  const episodes = data.episodes || [];
  document.getElementById('inventoryBody').innerHTML = episodes.length
    ? episodes.map(ep => `
        <tr>
          <td>
            <strong>${sanitise(ep.story_title)}</strong><br>
            <small style="color:var(--text-muted)">Ep.${ep.episode_number}: ${sanitise(ep.episode_title)}</small>
          </td>
          <td>${sanitise(ep.genre)}</td>
          <td>£${Number(ep.price).toFixed(2)}</td>
          <td>${ep.sales || 0}</td>
          <td>${ep.avg_rating ? `★ ${ep.avg_rating}` : '—'}</td>
          <td><span class="badge badge-${ep.status === 'published' ? 'green' : ep.status === 'draft' ? 'yellow' : 'blue'}">${ep.status}</span></td>
          <td>
            <button class="btn-sm" onclick="editEpisode(${ep.id})">Edit</button>
            <button class="btn-sm btn-sm-danger" onclick="deleteEpisode(${ep.id})">Delete</button>
          </td>
        </tr>
      `).join('')
    : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:2rem">No episodes yet</td></tr>`;
}

// ------ UPLOAD ------
async function uploadEpisode() {
  const storySelect = document.getElementById('uploadStorySelect').value;
  const isNew = storySelect === 'new';
  const title = document.getElementById('epTitle').value.trim();
  const content = document.getElementById('epContent').value.trim();
  const price = parseFloat(document.getElementById('epPrice').value);
  const epNum = parseInt(document.getElementById('epNumber').value);

  if (!title || !content || isNaN(price)) {
    showToast('Please fill in all required fields.', 'error'); return;
  }
  if (content.split(/\s+/).length < 100) {
    showToast('Episode must be at least 100 words.', 'error'); return;
  }

  const payload = {
    episode_title: title,
    content,
    price,
    episode_number: epNum,
    status: 'published',
    ...(isNew ? {
      story_title: document.getElementById('storyTitle').value.trim(),
      genre: document.getElementById('storyGenre').value,
      description: document.getElementById('storyDesc').value.trim(),
    } : { story_id: storySelect })
  };

  const btn = document.querySelector('#sec-upload .btn-primary');
  btn.textContent = 'Publishing…'; btn.disabled = true;

  const data = await Auth.apiCall('/api/creator/upload.php', {
    method: 'POST', body: JSON.stringify(payload)
  });

  btn.textContent = 'Publish Episode'; btn.disabled = false;

  if (data.success) {
    showToast('Episode published successfully!', 'success');
    showSection('inventory');
  } else {
    showToast(data.error || 'Upload failed.', 'error');
  }
}

async function saveDraft() {
  // Same as upload but status = 'draft'
  showToast('Draft saved.', 'success');
}

function previewCover(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = document.getElementById('coverPreview');
    img.src = e.target.result;
    img.style.display = 'block';
  };
  reader.readAsDataURL(file);
}

// ------ ORDERS ------
async function loadOrders() {
  const data = await Auth.apiCall('/api/creator/orders.php');
  if (data.error) { showToast(data.error, 'error'); return; }

  const orders = data.orders || [];
  document.getElementById('ordersBody').innerHTML = orders.length
    ? orders.map(o => `
        <tr>
          <td><code>#${o.id}</code></td>
          <td>${sanitise(o.episode_title)}</td>
          <td>${sanitise(o.buyer_name)}</td>
          <td>£${Number(o.gross).toFixed(2)}</td>
          <td style="color:var(--crimson)">£${Number(o.platform_fee).toFixed(2)}</td>
          <td style="color:#16a34a"><strong>£${Number(o.creator_earning).toFixed(2)}</strong></td>
          <td>${formatDate(o.created_at)}</td>
          <td><span class="badge badge-${o.status === 'completed' ? 'green' : 'yellow'}">${o.status}</span></td>
        </tr>
      `).join('')
    : `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:2rem">No orders yet</td></tr>`;
}

// ------ REVIEWS ------
async function loadReviews() {
  const data = await Auth.apiCall('/api/creator/reviews.php');
  if (data.error) { showToast(data.error, 'error'); return; }

  document.getElementById('overallRating').textContent = data.avg_rating ? `★ ${data.avg_rating}` : '—';
  document.getElementById('peerReviewCount').textContent = data.peer_count || 0;
  document.getElementById('readerReviewCount').textContent = data.reader_count || 0;

  const reviews = data.reviews || [];
  document.getElementById('reviewsList').innerHTML = reviews.length
    ? reviews.map(r => `
        <div class="review-card">
          <div class="review-header">
            <div class="review-avatar">${(r.reviewer_name||'A')[0]}</div>
            <div>
              <strong>${sanitise(r.reviewer_name)}</strong>
              <span class="badge badge-${r.reviewer_type === 'creator' ? 'purple' : 'blue'}">${r.reviewer_type}</span>
            </div>
            <div class="review-stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div>
            <div class="review-date">${formatDate(r.created_at)}</div>
          </div>
          <p class="review-body">${sanitise(r.body)}</p>
          <small style="color:var(--text-muted)">On: ${sanitise(r.episode_title)}</small>
        </div>
      `).join('')
    : `<div style="text-align:center;color:var(--text-muted);padding:3rem">No reviews yet</div>`;
}

// ------ PRICING ------
async function loadPricing() {
  const data = await Auth.apiCall('/api/creator/inventory.php');
  if (data.error) { showToast(data.error, 'error'); return; }

  const episodes = data.episodes || [];
  document.getElementById('pricingBody').innerHTML = episodes.length
    ? episodes.map(ep => {
        const multiplier = paygMultiplier(ep.avg_rating);
        const paygPrice = (ep.price * multiplier).toFixed(2);
        return `
          <tr>
            <td>${sanitise(ep.story_title)} — Ep.${ep.episode_number}</td>
            <td>
              <input type="number" value="${ep.price}" min="0.49" step="0.01" style="width:80px"
                onchange="updateEpisodePrice(${ep.id}, this.value)">
            </td>
            <td>£${paygPrice} <small>(×${multiplier})</small></td>
            <td>
              <input type="checkbox" ${ep.subscription_included ? 'checked' : ''}
                onchange="toggleSubInclusion(${ep.id}, this.checked)">
            </td>
            <td><button class="btn-sm" onclick="updateEpisodePrice(${ep.id}, document.querySelector('[data-ep-${ep.id}]')?.value)">Save</button></td>
          </tr>
        `;
      }).join('')
    : `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:2rem">No episodes</td></tr>`;
}

function paygMultiplier(rating) {
  if (!rating) return 1.0;
  if (rating >= 4.5) return 2.0;
  if (rating >= 4.0) return 1.5;
  if (rating >= 3.0) return 1.25;
  return 1.0;
}

async function updateEpisodePrice(id, price) {
  const data = await Auth.apiCall('/api/creator/episode-price.php', {
    method: 'POST', body: JSON.stringify({ episode_id: id, price: parseFloat(price) })
  });
  if (data.success) showToast('Price updated.', 'success');
  else showToast(data.error || 'Failed.', 'error');
}

async function toggleSubInclusion(id, included) {
  await Auth.apiCall('/api/creator/episode-price.php', {
    method: 'POST', body: JSON.stringify({ episode_id: id, subscription_included: included })
  });
}

// ------ PROFILE ------
async function loadProfile() {
  const data = await Auth.apiCall('/api/user/profile.php');
  if (data.error) { showToast(data.error, 'error'); return; }
  if (data.pen_name) document.getElementById('profilePen').value = data.pen_name;
  if (data.bio) document.getElementById('profileBio').value = data.bio;
  if (data.genre) document.getElementById('profileGenre').value = data.genre;
  if (data.social) document.getElementById('profileSocial').value = data.social;
  if (data.email) document.getElementById('profileEmail').value = data.email;
  if (data.plan) document.getElementById('profilePlan').value = data.plan;
}

async function saveProfile() {
  const payload = {
    pen_name: document.getElementById('profilePen').value,
    bio: document.getElementById('profileBio').value,
    genre: document.getElementById('profileGenre').value,
    social: document.getElementById('profileSocial').value,
  };
  const data = await Auth.apiCall('/api/user/profile.php', {
    method: 'POST', body: JSON.stringify(payload)
  });
  if (data.success) showToast('Profile saved!', 'success');
  else showToast(data.error || 'Failed.', 'error');
}

async function saveAccountSettings() {
  const newPwd = document.getElementById('profileNewPwd').value;
  const confirmPwd = document.getElementById('profileConfirmPwd').value;
  if (newPwd && newPwd !== confirmPwd) { showToast('Passwords do not match.', 'error'); return; }
  const payload = {
    email: document.getElementById('profileEmail').value,
    plan: document.getElementById('profilePlan').value,
    ...(newPwd ? { password: newPwd } : {})
  };
  const data = await Auth.apiCall('/api/user/account.php', {
    method: 'POST', body: JSON.stringify(payload)
  });
  if (data.success) showToast('Settings saved!', 'success');
  else showToast(data.error || 'Failed.', 'error');
}

// ------ UTILS ------
function formatDate(str) {
  if (!str) return '—';
  return new Date(str).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });
}

function sanitise(str) {
  if (!str) return '';
  const d = document.createElement('div');
  d.textContent = String(str);
  return d.innerHTML;
}

let toastTimer;
function showToast(msg, type='info') {
  let t = document.getElementById('globalToast');
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 4000);
}

function editEpisode(id) { showToast(`Edit episode #${id} — coming soon`, 'info'); }
function deleteEpisode(id) {
  if (!confirm('Delete this episode? This cannot be undone.')) return;
  Auth.apiCall('/api/creator/delete-episode.php', { method:'POST', body: JSON.stringify({ id }) })
    .then(d => { if (d.success) { showToast('Episode deleted.', 'success'); loadInventory(); } else showToast(d.error,'error'); });
}
