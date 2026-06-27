// ============================================================
//  STORYVERSE — AUTH.JS  (JWT client-side manager)
//  All real JWT signing/verification happens server-side (PHP).
//  This file manages tokens in the browser securely.
// ============================================================

const Auth = (() => {

  const TOKEN_KEY   = 'sv_token';
  const REFRESH_KEY = 'sv_refresh';
  const USER_KEY    = 'sv_user';

  // ---- Decode JWT payload (base64url) WITHOUT verifying signature
  // Signature verification is done server-side on every API call.
  function decodePayload(token) {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(payload));
    } catch { return null; }
  }

  // ---- Check token expiry client-side (defence in depth)
  function isExpired(token) {
    const p = decodePayload(token);
    if (!p || !p.exp) return true;
    return Date.now() / 1000 > p.exp;
  }

  // ---- Store tokens — HttpOnly cookies are preferred for production.
  // Here we use sessionStorage (cleared on tab close) for access token
  // and localStorage for refresh token only.
  function storeTokens(accessToken, refreshToken, user) {
    sessionStorage.setItem(TOKEN_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearTokens() {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function getAccessToken() {
    return sessionStorage.getItem(TOKEN_KEY);
  }

  function getRefreshToken() {
    return localStorage.getItem(REFRESH_KEY);
  }

  function getCachedUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
  }

  function verifyToken(token) {
    if (!token) return false;
    if (isExpired(token)) return false;
    return true;
  }

  function getUser(token) {
    const t = token || getAccessToken();
    if (!t) return null;
    return decodePayload(t);
  }

  // ---- API call helper with auto-refresh ----
  async function apiCall(url, options = {}) {
    let token = getAccessToken();

    // Try refresh if no access token
    if (!token || isExpired(token)) {
      const refreshed = await tryRefresh();
      if (!refreshed) {
        Auth.logout();
        return { error: 'Session expired. Please sign in again.' };
      }
      token = getAccessToken();
    }

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'X-Requested-With': 'XMLHttpRequest',
      ...(options.headers || {})
    };

    try {
      const res = await fetch(url, { ...options, headers });

      if (res.status === 401) {
        const refreshed = await tryRefresh();
        if (!refreshed) { Auth.logout(); return { error: 'Unauthorized' }; }
        return apiCall(url, options); // retry once
      }

      const data = await res.json();
      return data;
    } catch (e) {
      return { error: 'Network error. Please try again.' };
    }
  }

  async function tryRefresh() {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;
    try {
      const res = await fetch('/api/auth/refresh.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ refresh_token: refreshToken })
      });
      const data = await res.json();
      if (data.access_token) {
        sessionStorage.setItem(TOKEN_KEY, data.access_token);
        return true;
      }
      return false;
    } catch { return false; }
  }

  // ---- Login ----
  async function login(email, password) {
    const res = await fetch('/api/auth/login.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (data.access_token) {
      storeTokens(data.access_token, data.refresh_token, data.user);
      return { success: true, user: data.user };
    }
    return { success: false, error: data.error || 'Login failed' };
  }

  // ---- Register ----
  async function register(payload) {
    const res = await fetch('/api/auth/register.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.access_token) {
      storeTokens(data.access_token, data.refresh_token, data.user);
      return { success: true, user: data.user };
    }
    return { success: false, error: data.error || 'Registration failed' };
  }

  // ---- Logout ----
  function logout() {
    clearTokens();
    window.location.href = '/index.html';
  }

  // ---- Check auth and redirect ----
  function requireAuth(redirectPath) {
    const token = getAccessToken();
    if (!token || isExpired(token)) {
      const refresh = getRefreshToken();
      if (refresh) {
        tryRefresh().then(ok => {
          if (!ok) window.location.href = redirectPath || '/index.html';
        });
      } else {
        window.location.href = redirectPath || '/index.html';
      }
      return false;
    }
    return true;
  }

  return {
    login, register, logout, requireAuth,
    apiCall, getAccessToken, getUser, verifyToken, getCachedUser,
    storeTokens
  };
})();

// ---- FORM HANDLERS (used on index.html) ----

async function handleLogin() {
  const email    = document.getElementById('loginEmail')?.value?.trim();
  const password = document.getElementById('loginPassword')?.value;
  const errEl    = document.getElementById('loginError');

  if (!email || !password) {
    showFormError(errEl, 'Please enter your email and password.');
    return;
  }

  const btn = document.querySelector('#loginModal .btn-primary');
  btn.textContent = 'Signing in…'; btn.disabled = true;

  const result = await Auth.login(email, password);

  btn.textContent = 'Sign In'; btn.disabled = false;

  if (result.success) {
    closeModal('loginModal');
    showToast('Welcome back!', 'success');
    setTimeout(() => {
      window.location.href = result.user.role === 'creator'
        ? '/creator-dashboard.html'
        : '/reader-dashboard.html';
    }, 800);
  } else {
    showFormError(errEl, result.error);
  }
}

async function handleRegister(type) {
  if (type === 'reader') {
    const first    = document.getElementById('regFirst')?.value?.trim();
    const last     = document.getElementById('regLast')?.value?.trim();
    const email    = document.getElementById('regEmail')?.value?.trim();
    const password = document.getElementById('regPassword')?.value;
    const plan     = document.getElementById('regPlan')?.value;
    const errEl    = document.getElementById('registerError');

    if (!first || !last || !email || !password) {
      showFormError(errEl, 'Please fill in all fields.');
      return;
    }
    if (password.length < 8) {
      showFormError(errEl, 'Password must be at least 8 characters.');
      return;
    }

    const btn = document.querySelector('#registerModal .btn-primary');
    btn.textContent = 'Creating account…'; btn.disabled = true;

    const result = await Auth.register({ first, last, email, password, plan, role: 'reader' });

    btn.textContent = 'Create Account'; btn.disabled = false;

    if (result.success) {
      closeModal('registerModal');
      showToast('Account created! Welcome to StoryVerse.', 'success');
      setTimeout(() => window.location.href = '/reader-dashboard.html', 800);
    } else {
      showFormError(errEl, result.error);
    }
  } else {
    const first    = document.getElementById('crFirst')?.value?.trim();
    const last     = document.getElementById('crLast')?.value?.trim();
    const pen      = document.getElementById('crPen')?.value?.trim();
    const email    = document.getElementById('crEmail')?.value?.trim();
    const password = document.getElementById('crPassword')?.value;
    const plan     = document.getElementById('crPlan')?.value;
    const bank     = document.getElementById('crBank')?.value?.trim();
    const errEl    = document.getElementById('creatorRegError');

    if (!first || !last || !email || !password || !pen) {
      showFormError(errEl, 'Please fill in all required fields.');
      return;
    }

    const btn = document.querySelector('#creatorRegModal .btn-primary');
    btn.textContent = 'Creating account…'; btn.disabled = true;

    const result = await Auth.register({ first, last, pen_name: pen, email, password, plan, bank_details: bank, role: 'creator' });

    btn.textContent = 'Create Creator Account'; btn.disabled = false;

    if (result.success) {
      closeModal('creatorRegModal');
      showToast('Creator account ready! Let\'s start building.', 'success');
      setTimeout(() => window.location.href = '/creator-dashboard.html', 800);
    } else {
      showFormError(errEl, result.error);
    }
  }
}

function showFormError(el, msg) {
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 5000);
}

// XSS: sanitise any user-inserted HTML
function sanitise(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}
