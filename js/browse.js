// ============================================================
//  STORYVERSE — BROWSE.JS
// ============================================================

let allStories   = [];
let filteredStories = [];
let currentPage  = 0;
const PAGE_SIZE  = 12;
let stripe       = null;
let cardEl       = null;
let pendingEpId  = null;
let pendingClientSecret = null;

document.addEventListener('DOMContentLoaded', async () => {
  // Update nav if logged in
  const token = Auth.getAccessToken();
  if (token && Auth.verifyToken(token)) {
    const user = Auth.getUser(token);
    const actions = document.getElementById('navActions');
    if (actions) {
      actions.innerHTML = `
        <a href="${user.role === 'creator' ? 'creator-dashboard.html' : 'reader-dashboard.html'}"
           class="btn-ghost" style="text-decoration:none">My Dashboard</a>
        <button class="btn-primary" onclick="Auth.logout()">Sign Out</button>
      `;
    }
  }
  await loadBrowseStories();
  initStripe();
});

async function loadBrowseStories() {
  const data = await fetch('/api/browse/stories.php').then(r => r.json()).catch(() => ({ stories: [] }));
  allStories = data.stories || getDemoStories();
  filterStories();
}

function getDemoStories() {
  return Array.from({ length: 24 }, (_, i) => ({
    id: i + 1,
    title: ['The Obsidian Crown','Midnight Protocols','Letters to the Void','The Glass Detective',
            'Ember and Ash','Circuit Souls','The Last Cartographer','Wolves of the Pale Court',
            'Between Two Suns','The Alchemist\'s Daughter','Red Horizon','Static Dreams'][i % 12],
    author: ['S. Blackwell','D. Tanaka','M. Osei','A. Rivera','P. Chen','L. Okafor'][i % 6],
    genre: ['Fantasy','Sci-Fi','Literary Fiction','Thriller','Romance','Horror'][i % 6],
    episodes: Math.floor(Math.random() * 20) + 3,
    rating: (3.5 + Math.random() * 1.5).toFixed(1),
    price: (0.99 + (i % 4) * 0.5).toFixed(2),
    subscription_included: i % 3 !== 0,
    thumb: `t${(i % 4) + 1}`,
  }));
}

function filterStories() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const genre  = document.getElementById('genreFilter').value;
  const sort   = document.getElementById('sortFilter').value;
  const access = document.getElementById('accessFilter').value;

  filteredStories = allStories.filter(s => {
    if (search && !s.title.toLowerCase().includes(search) && !s.author.toLowerCase().includes(search)) return false;
    if (genre && s.genre !== genre) return false;
    if (access === 'sub' && !s.subscription_included) return false;
    if (access === 'payg' && s.subscription_included) return false;
    return true;
  });

  filteredStories.sort((a, b) => {
    if (sort === 'rating')     return b.rating - a.rating;
    if (sort === 'price_asc')  return a.price - b.price;
    if (sort === 'price_desc') return b.price - a.price;
    return b.id - a.id; // newest
  });

  currentPage = 0;
  renderGrid();
}

function renderGrid() {
  const grid = document.getElementById('browseGrid');
  const page = filteredStories.slice(0, PAGE_SIZE);
  grid.innerHTML = page.map(storyCard).join('');
  document.getElementById('loadMoreWrap').style.display =
    filteredStories.length > PAGE_SIZE ? 'block' : 'none';
}

function loadMore() {
  currentPage++;
  const next = filteredStories.slice(0, (currentPage + 1) * PAGE_SIZE);
  document.getElementById('browseGrid').innerHTML = next.map(storyCard).join('');
}

function storyCard(s) {
  const rating = parseFloat(s.rating);
  const multiplier = rating >= 4.5 ? 2.0 : rating >= 4.0 ? 1.5 : rating >= 3.0 ? 1.25 : 1.0;
  const paygPrice = (parseFloat(s.price) * multiplier).toFixed(2);
  return `
    <div class="story-card">
      <div class="story-thumb ${s.thumb || 't1'}" onclick="openStoryDetail(${s.id})">
        <span class="story-genre">${sanitise(s.genre)}</span>
        ${s.subscription_included ? '<span class="sub-badge" style="position:absolute;top:0.75rem;right:0.75rem">SUB ✓</span>' : ''}
      </div>
      <div class="story-body">
        <div class="story-title" onclick="openStoryDetail(${s.id})" style="cursor:pointer">${sanitise(s.title)}</div>
        <div class="story-author">by ${sanitise(s.author)}</div>
        <div class="story-meta">
          <span class="story-episodes">${s.episodes} eps</span>
          <span class="story-rating">★ ${s.rating}</span>
          <span class="payg-price-tag">PAYG £${paygPrice}/ep</span>
        </div>
        <button class="unlock-btn" onclick="attemptUnlock(${s.id})">
          ${s.subscription_included ? '📖 Read (Subscription)' : `🔓 Unlock — £${paygPrice}`}
        </button>
      </div>
    </div>
  `;
}

function openStoryDetail(id) {
  const story = filteredStories.find(s => s.id === id);
  if (!story) return;
  const modal = document.getElementById('episodeModalContent');
  modal.innerHTML = `
    <h2 style="font-family:var(--font-display)">${sanitise(story.title)}</h2>
    <p style="color:var(--text-muted);margin-bottom:1.5rem">by ${sanitise(story.author)} · ${story.genre} · ${story.episodes} episodes</p>
    <div style="display:flex;gap:1rem;margin-bottom:1.5rem;flex-wrap:wrap">
      <span class="story-rating">★ ${story.rating}</span>
      ${story.subscription_included ? '<span class="sub-badge">Included in subscription</span>' : ''}
      <span class="payg-price-tag">PAYG from £${story.price}/ep</span>
    </div>
    <h4 style="margin-bottom:0.75rem;font-size:0.875rem;letter-spacing:0.04em;text-transform:uppercase">Episodes</h4>
    ${Array.from({length: story.episodes}, (_, i) => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem 0;border-bottom:1px solid var(--border)">
        <span>Episode ${i+1}</span>
        <button class="btn-sm" onclick="closeModal('episodeModal');attemptUnlock(${story.id},${i+1})">Unlock £${story.price}</button>
      </div>
    `).join('')}
  `;
  openModal('episodeModal');
}

async function attemptUnlock(storyId, epNum = 1) {
  const token = Auth.getAccessToken();
  if (!token || !Auth.verifyToken(token)) {
    showToast('Please sign in to unlock episodes.', 'info');
    openModal('loginModal');
    return;
  }
  const story = filteredStories.find(s => s.id === storyId);
  if (!story) return;

  // Check if subscription covers it
  const user = Auth.getUser();
  if (story.subscription_included && user.plan !== 'free' && user.plan !== 'payg') {
    // Unlock via subscription
    const data = await Auth.apiCall('/api/reader/unlock-sub.php', {
      method: 'POST',
      body: JSON.stringify({ episode_id: `${storyId}_${epNum}` })
    });
    if (data.success) {
      showToast('Episode unlocked! Go to your library.', 'success');
    } else {
      showToast(data.error || 'Could not unlock episode.', 'error');
    }
    return;
  }

  // PAYG purchase
  pendingEpId = `${storyId}`;
  const rating = parseFloat(story.rating);
  const mult = rating >= 4.5 ? 2.0 : rating >= 4.0 ? 1.5 : rating >= 3.0 ? 1.25 : 1.0;
  const price = (parseFloat(story.price) * mult).toFixed(2);
  document.getElementById('paymentDesc').textContent = `${story.title} — Episode ${epNum} · £${price}`;
  openModal('paymentModal');

  // Get client secret
  const piData = await Auth.apiCall('/api/payments/buy-episode.php', {
    method: 'POST',
    body: JSON.stringify({ episode_id: storyId, episode_number: epNum })
  });
  if (piData.client_secret) {
    pendingClientSecret = piData.client_secret;
    // Mount Stripe card
    if (stripe && !cardEl) {
      const elements = stripe.elements();
      cardEl = elements.create('card', { style: { base: { fontSize: '15px', color: '#1a1620' } } });
      cardEl.mount('#card-element-browse');
    }
  } else {
    showToast(piData.error || 'Unable to initiate payment.', 'error');
    closeModal('paymentModal');
  }
}

async function confirmEpisodePayment() {
  if (!stripe || !cardEl || !pendingClientSecret) { showToast('Payment not ready.', 'error'); return; }
  const btn = document.getElementById('confirmPayBtn');
  btn.textContent = 'Processing…'; btn.disabled = true;
  const result = await stripe.confirmCardPayment(pendingClientSecret, { payment_method: { card: cardEl } });
  btn.textContent = 'Pay & Unlock'; btn.disabled = false;
  if (result.error) {
    showToast(result.error.message, 'error');
  } else {
    closeModal('paymentModal');
    showToast('Episode unlocked! Check your library.', 'success');
    pendingClientSecret = null; cardEl = null;
  }
}

function initStripe() {
  const s = document.createElement('script');
  s.src = 'https://js.stripe.com/v3/';
  s.onload = () => { stripe = Stripe('pk_live_YOUR_STRIPE_PUBLISHABLE_KEY'); };
  document.head.appendChild(s);
}

// Modal helpers
function openModal(id)  { document.getElementById(id).classList.add('active'); document.body.style.overflow='hidden'; }
function closeModal(id) { document.getElementById(id).classList.remove('active'); document.body.style.overflow=''; }
document.addEventListener('click', e => { if (e.target.classList.contains('modal-overlay')) closeModal(e.target.id); });

let toastTimer;
function showToast(msg, type='info') {
  const t = document.getElementById('globalToast');
  t.textContent = msg; t.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 4000);
}
function sanitise(str) {
  const d = document.createElement('div'); d.textContent = String(str||''); return d.innerHTML;
}
