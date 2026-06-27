// ============================================================
//  STORYVERSE — READER DASHBOARD JS
// ============================================================

let currentEpisode = null;
let currentVoice = 'dramatic';
let isPlaying = false;
let playerInterval = null;
let playerProgress = 0;
let playerDuration = 300; // seconds, overridden per episode
let currentRating = 0;
let stripeInstance = null;
let cardElement = null;

// ------ SECTION SWITCHING ------
function showSection(name) {
  document.querySelectorAll('.dashboard-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
  const sec = document.getElementById(`sec-${name}`);
  if (sec) sec.classList.add('active');
  document.querySelectorAll('.sidebar-nav a').forEach(a => {
    if (a.getAttribute('onclick')?.includes(`'${name}'`)) a.classList.add('active');
  });
  loadSectionData(name);
}

function loadSectionData(name) {
  switch(name) {
    case 'library': loadLibrary(); break;
    case 'subscription': loadSubscription(); break;
    case 'orders': loadReaderOrders(); break;
    case 'profile': loadReaderProfile(); break;
  }
}

// ------ INIT ------
document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.requireAuth()) return;
  const user = Auth.getUser();
  if (user) {
    const initials = ((user.first||'')[0]||'') + ((user.last||'')[0]||'');
    document.getElementById('readerAvatar').textContent = initials.toUpperCase() || 'RD';
    document.getElementById('readerName').textContent = `${user.first || ''} ${user.last || ''}`.trim() || 'Reader';
    document.getElementById('readerPlan').textContent = formatPlanName(user.plan);
  }
  initStripe();
  loadLibrary();
});

function formatPlanName(plan) {
  const names = { free:'Free Plan', explorer:'Explorer — £10.99/mo', adventurer:'Adventurer — £40.99/mo', unlimited:'Unlimited — £99.99/mo', payg:'Pay As You Go' };
  return names[plan] || 'Free Plan';
}

// ------ STRIPE INIT ------
function initStripe() {
  if (typeof Stripe === 'undefined') {
    // Load Stripe.js dynamically
    const script = document.createElement('script');
    script.src = 'https://js.stripe.com/v3/';
    script.onload = () => setupStripe();
    document.head.appendChild(script);
  } else { setupStripe(); }
}

function setupStripe() {
  stripeInstance = Stripe('pk_live_YOUR_STRIPE_PUBLISHABLE_KEY');
  const elements = stripeInstance.elements();
  const style = {
    base: { color: '#1a1620', fontFamily: 'DM Sans, sans-serif', fontSize: '15px', '::placeholder': { color: '#a09aa8' } },
    invalid: { color: '#c0392b' }
  };
  const paygEl = document.getElementById('card-element-payg');
  if (paygEl) {
    cardElement = elements.create('card', { style });
    cardElement.mount('#card-element-payg');
  }
}

// ------ LIBRARY ------
async function loadLibrary() {
  const data = await Auth.apiCall('/api/reader/library.php');
  if (data.error) { showToast(data.error, 'error'); return; }

  const episodes = data.episodes || [];
  const grid = document.getElementById('libraryGrid');
  const empty = document.getElementById('libraryEmpty');

  if (!episodes.length) {
    empty.classList.remove('hidden');
    grid.innerHTML = '';
    return;
  }
  empty.classList.add('hidden');
  grid.innerHTML = episodes.map(ep => `
    <div class="story-card" onclick="openEpisode(${JSON.stringify(ep).replace(/"/g,'&quot;')})">
      <div class="story-thumb t${(ep.id % 4) + 1}">
        <span class="story-genre">${sanitise(ep.genre)}</span>
      </div>
      <div class="story-body">
        <div class="story-title">${sanitise(ep.story_title)}</div>
        <div class="story-author">by ${sanitise(ep.author_name)}</div>
        <div class="story-meta">
          <span class="story-episodes">Ep. ${ep.episode_number}</span>
          <span style="font-size:0.78rem;color:${ep.progress > 0 ? '#16a34a' : 'var(--text-muted)'}">${ep.progress > 0 ? Math.round(ep.progress)+'% read' : 'Not started'}</span>
        </div>
      </div>
    </div>
  `).join('');
}

// ------ EPISODE PLAYER ------
function openEpisode(ep) {
  currentEpisode = ep;
  playerProgress = (ep.progress / 100) * playerDuration;

  document.getElementById('playerEpTitle').textContent = ep.episode_title || ep.story_title;
  document.getElementById('playerEpMeta').textContent = `${ep.story_title} — ${ep.author_name}`;
  document.getElementById('playerNoContent').classList.add('hidden');
  document.getElementById('playerContent').classList.remove('hidden');

  // Apply preferred voice from profile
  const pref = localStorage.getItem('sv_voice_pref') || 'dramatic';
  setVoice(pref, document.querySelector(`.voice-btn[onclick*="${pref}"]`));

  loadTranscript(ep);
  updateProgressDisplay();
  showSection('player');
}

function loadTranscript(ep) {
  const ta = document.getElementById('transcriptArea');
  // Content from API — sanitised
  const words = (ep.content || 'Transcript loading…').split(' ');
  ta.innerHTML = words.map((w, i) =>
    `<span class="transcript-word" data-idx="${i}">${sanitise(w)} </span>`
  ).join('');
  playerDuration = Math.max(60, words.length * 0.4); // ~0.4s per word TTS estimate
}

function togglePlay() {
  isPlaying = !isPlaying;
  const btn = document.getElementById('playPauseBtn');
  btn.textContent = isPlaying ? '⏸' : '▶';

  if (isPlaying) {
    playerInterval = setInterval(() => {
      playerProgress += 1;
      if (playerProgress >= playerDuration) {
        playerProgress = playerDuration;
        isPlaying = false;
        clearInterval(playerInterval);
        btn.textContent = '▶';
        saveProgress(100);
      }
      updateProgressDisplay();
      highlightTranscriptWord();
      // Auto-save every 10s
      if (playerProgress % 10 === 0) {
        saveProgress((playerProgress / playerDuration) * 100);
      }
    }, 1000);
  } else {
    clearInterval(playerInterval);
  }
}

function highlightTranscriptWord() {
  const words = document.querySelectorAll('.transcript-word');
  const idx = Math.floor((playerProgress / playerDuration) * words.length);
  words.forEach(w => w.classList.remove('highlight'));
  if (words[idx]) {
    words[idx].classList.add('highlight');
    words[idx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function updateProgressDisplay() {
  const pct = (playerProgress / playerDuration) * 100;
  document.getElementById('playerProgressFill').style.width = `${pct}%`;
  document.getElementById('playerTime').textContent = `${formatTime(playerProgress)} / ${formatTime(playerDuration)}`;
}

function seekPlayer(e) {
  const bar = document.getElementById('playerProgressBar');
  const rect = bar.getBoundingClientRect();
  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  playerProgress = pct * playerDuration;
  updateProgressDisplay();
}

function skipBack() { playerProgress = Math.max(0, playerProgress - 15); updateProgressDisplay(); }
function skipForward() { playerProgress = Math.min(playerDuration, playerProgress + 15); updateProgressDisplay(); }
function closePlayer() { clearInterval(playerInterval); isPlaying = false; currentEpisode = null; showSection('library'); }

function setVoice(voice, btn) {
  currentVoice = voice;
  localStorage.setItem('sv_voice_pref', voice);
  document.querySelectorAll('.voice-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  showToast(`Voice: ${voice}`, 'info');
  // Real TTS: call /api/reader/tts.php with episode_id + voice
}

function toggleTranscript() {
  const ta = document.getElementById('transcriptArea');
  ta.style.display = ta.style.display === 'none' ? 'block' : 'none';
}

async function saveProgress(pct) {
  if (!currentEpisode) return;
  await Auth.apiCall('/api/reader/progress.php', {
    method: 'POST',
    body: JSON.stringify({ episode_id: currentEpisode.id, progress: pct })
  });
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2,'0');
  return `${m}:${s}`;
}

// ------ RATING ------
function setRating(n) {
  currentRating = n;
  document.querySelectorAll('.star').forEach((s, i) => {
    s.classList.toggle('filled', i < n);
  });
}

async function submitReview() {
  if (!currentEpisode) { showToast('No episode selected.', 'error'); return; }
  if (!currentRating) { showToast('Please select a star rating.', 'error'); return; }
  const body = document.getElementById('reviewText').value.trim();
  const data = await Auth.apiCall('/api/reader/review.php', {
    method: 'POST',
    body: JSON.stringify({ episode_id: currentEpisode.id, rating: currentRating, body })
  });
  if (data.success) {
    showToast('Review submitted! Thank you.', 'success');
    document.getElementById('reviewText').value = '';
    setRating(0);
  } else {
    showToast(data.error || 'Failed to submit review.', 'error');
  }
}

// ------ SUBSCRIPTION ------
async function loadSubscription() {
  const data = await Auth.apiCall('/api/reader/subscription.php');
  if (data.error) { showToast(data.error,'error'); return; }

  const planNames = { free:'Free', explorer:'Explorer', adventurer:'Adventurer', unlimited:'Unlimited', payg:'Pay As You Go' };
  const planPrices = { free:'£0', explorer:'£10.99', adventurer:'£40.99', unlimited:'£99.99', payg:'Variable' };
  const p = data.plan || 'free';

  document.getElementById('currentPlanBody').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <div>
        <div style="font-family:var(--font-display);font-size:1.5rem;font-weight:700">${planNames[p]}</div>
        <div style="color:var(--text-muted);font-size:0.875rem">${planPrices[p]}/mo • ${data.episodes_used || 0} episodes used this month</div>
        ${data.next_billing ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.25rem">Next billing: ${formatDate(data.next_billing)}</div>` : ''}
        ${p === 'payg' ? `<div style="margin-top:0.5rem"><strong>PAYG Balance: £${(data.payg_balance/100).toFixed(2)}</strong></div>` : ''}
      </div>
      <span class="badge badge-green">Active</span>
    </div>
  `;
}

async function selectReaderPlan(plan) {
  if (plan === 'free') {
    const data = await Auth.apiCall('/api/reader/subscription.php', {
      method: 'POST', body: JSON.stringify({ plan })
    });
    if (data.success) { showToast('Plan updated to Free.', 'success'); loadSubscription(); }
    return;
  }
  // For paid plans, initiate Stripe checkout
  const data = await Auth.apiCall('/api/payments/create-subscription.php', {
    method: 'POST', body: JSON.stringify({ plan })
  });
  if (data.checkout_url) {
    window.location.href = data.checkout_url;
  } else {
    showToast(data.error || 'Unable to start checkout.', 'error');
  }
}

async function topUpPayg() {
  if (!cardElement) { showToast('Payment form not ready.', 'error'); return; }
  const amount = parseInt(document.getElementById('paygAmount').value);

  const pi = await Auth.apiCall('/api/payments/payg-topup.php', {
    method: 'POST', body: JSON.stringify({ amount })
  });
  if (!pi.client_secret) { showToast(pi.error || 'Payment failed.', 'error'); return; }

  const result = await stripeInstance.confirmCardPayment(pi.client_secret, {
    payment_method: { card: cardElement }
  });

  if (result.error) {
    showToast(result.error.message, 'error');
  } else {
    showToast(`£${(amount/100).toFixed(2)} added to your PAYG balance!`, 'success');
    loadSubscription();
  }
}

// ------ ORDERS ------
async function loadReaderOrders() {
  const data = await Auth.apiCall('/api/reader/orders.php');
  if (data.error) { showToast(data.error,'error'); return; }
  const orders = data.orders || [];
  document.getElementById('readerOrdersBody').innerHTML = orders.length
    ? orders.map(o => `
        <tr>
          <td>Ep.${o.episode_number}: ${sanitise(o.episode_title)}</td>
          <td>${sanitise(o.story_title)}</td>
          <td>${sanitise(o.author_name)}</td>
          <td>${o.amount === 0 ? '<span class="badge badge-green">Sub</span>' : `£${Number(o.amount/100).toFixed(2)}`}</td>
          <td>${formatDate(o.created_at)}</td>
          <td><button class="btn-sm" onclick="openEpisode({id:${o.episode_id},story_title:'${sanitise(o.story_title)}',episode_title:'${sanitise(o.episode_title)}',author_name:'${sanitise(o.author_name)}',episode_number:${o.episode_number},content:'',progress:0})">▶ Read</button></td>
        </tr>
      `).join('')
    : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:2rem">No purchases yet</td></tr>`;
}

// ------ PROFILE ------
async function loadReaderProfile() {
  const data = await Auth.apiCall('/api/user/profile.php');
  if (data.error) return;
  if (data.display_name) document.getElementById('readerDisplayName').value = data.display_name;
  if (data.email) document.getElementById('readerEmail').value = data.email;
  if (data.voice_pref) document.getElementById('readerVoicePref').value = data.voice_pref;
}

async function saveReaderProfile() {
  const newPwd = document.getElementById('readerNewPwd').value;
  const voice = document.getElementById('readerVoicePref').value;
  localStorage.setItem('sv_voice_pref', voice);
  const payload = {
    display_name: document.getElementById('readerDisplayName').value,
    email: document.getElementById('readerEmail').value,
    voice_pref: voice,
    ...(newPwd ? { password: newPwd } : {})
  };
  const data = await Auth.apiCall('/api/user/profile.php', {
    method: 'POST', body: JSON.stringify(payload)
  });
  if (data.success) showToast('Profile saved!', 'success');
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
