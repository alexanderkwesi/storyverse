// ============================================================
//  STORYVERSE — MAIN JS (Landing Page)
// ============================================================

// ------ FEATURED STORIES DATA (demo) ------
const DEMO_STORIES = [
  { id:1, title:"The Obsidian Crown", author:"S. Blackwell", genre:"Fantasy", episodes:12, rating:4.8, price:"£1.99/ep", thumb:"t1" },
  { id:2, title:"Midnight Protocols", author:"D. Tanaka", genre:"Sci-Fi", episodes:8, rating:4.6, price:"£1.49/ep", thumb:"t2" },
  { id:3, title:"Letters to the Void", author:"M. Osei", genre:"Literary", episodes:5, rating:4.9, price:"£2.49/ep", thumb:"t3" },
  { id:4, title:"The Glass Detective", author:"A. Rivera", genre:"Thriller", episodes:20, rating:4.7, price:"£1.79/ep", thumb:"t4" },
];

function renderFeaturedStories() {
  const grid = document.getElementById('featuredGrid');
  if (!grid) return;
  grid.innerHTML = DEMO_STORIES.map(s => `
    <div class="story-card" onclick="previewStory(${s.id})">
      <div class="story-thumb ${s.thumb}">
        <span class="story-genre">${s.genre}</span>
      </div>
      <div class="story-body">
        <div class="story-title">${s.title}</div>
        <div class="story-author">by ${s.author}</div>
        <div class="story-meta">
          <span class="story-episodes">${s.episodes} episodes</span>
          <span class="story-rating">★ ${s.rating}</span>
          <span class="story-price">${s.price}</span>
        </div>
      </div>
    </div>
  `).join('');
}

function previewStory(id) {
  const story = DEMO_STORIES.find(s => s.id === id);
  showToast(`"${story.title}" — Sign in to unlock episodes`, 'info');
}

// ------ MODAL SYSTEM ------
function openModal(id) {
  document.getElementById(id).classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeModal(id) {
  document.getElementById(id).classList.remove('active');
  document.body.style.overflow = '';
}
function switchModal(from, to) {
  closeModal(from);
  setTimeout(() => openModal(to), 150);
}

// Close modal on overlay click
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('active');
    document.body.style.overflow = '';
  }
});

// ------ TOAST NOTIFICATIONS ------
let toastTimer;
function showToast(msg, type = 'info') {
  let t = document.getElementById('globalToast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'globalToast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 4000);
}

// ------ STRIPE PLAN SELECTION (reader reg) ------
const regPlanSelect = document.getElementById('regPlan');
if (regPlanSelect) {
  regPlanSelect.addEventListener('change', () => {
    const container = document.getElementById('stripeReaderContainer');
    if (regPlanSelect.value !== 'free') {
      container.classList.remove('hidden');
    } else {
      container.classList.add('hidden');
    }
  });
}

// ------ NAV SCROLL EFFECT ------
window.addEventListener('scroll', () => {
  const nav = document.getElementById('mainNav');
  if (nav) {
    nav.style.background = window.scrollY > 20
      ? 'rgba(13,11,15,0.97)'
      : 'rgba(13,11,15,0.92)';
  }
});

// ------ MOBILE NAV ------
const hamburger = document.getElementById('navHamburger');
if (hamburger) {
  hamburger.addEventListener('click', () => {
    const links = document.querySelector('.nav-links');
    links.style.display = links.style.display === 'flex' ? 'none' : 'flex';
  });
}

// ------ INIT ------
document.addEventListener('DOMContentLoaded', () => {
  renderFeaturedStories();
  // Redirect if already logged in
  const token = localStorage.getItem('sv_token');
  if (token && Auth.verifyToken(token)) {
    const user = Auth.getUser(token);
    if (user.role === 'creator') {
      // Keep on landing, show nav changes
    }
  }
});
