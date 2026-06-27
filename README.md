# StoryVerse — Setup & Deployment Guide

## Stack
- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Backend**: PHP 8.1+ (REST API)
- **Database**: MySQL 8.0+ / MariaDB 10.5+
- **Payments**: Stripe (subscriptions + one-time + Stripe Connect for creator payouts)
- **Auth**: JWT (HS256) with refresh token rotation
- **Security**: Rate limiting, CSRF via XHR header, XSS sanitisation, prepared statements

---

## Directory Structure

```
storyverse/
├── index.html               # Landing page
├── browse.html              # Story browser
├── pricing.html             # Pricing page
├── creator-dashboard.html   # Creator dashboard
├── reader-dashboard.html    # Reader dashboard
├── schema.sql               # Full database schema
├── css/
│   ├── main.css             # Global styles
│   └── dashboard.css        # Dashboard styles
├── js/
│   ├── auth.js              # JWT client manager + form handlers
│   ├── main.js              # Landing page JS
│   ├── browse.js            # Browse/unlock page JS
│   ├── creator-dashboard.js # Creator dashboard logic
│   └── reader-dashboard.js  # Reader dashboard + audio player
├── includes/
│   └── jwt.php              # JWT lib, DB, security helpers
└── api/
    ├── auth/
    │   ├── login.php
    │   ├── register.php
    │   └── refresh.php
    ├── payments/
    │   ├── create-subscription.php
    │   ├── buy-episode.php
    │   ├── payg-topup.php
    │   └── webhook.php           ← Register with Stripe Dashboard
    ├── creator/
    │   ├── stats.php
    │   ├── wallet.php
    │   ├── payout.php
    │   ├── inventory.php
    │   ├── upload.php
    │   ├── orders.php
    │   ├── reviews.php
    │   ├── bank.php
    │   └── episode-price.php
    ├── reader/
    │   ├── library.php
    │   ├── progress.php
    │   ├── review.php
    │   ├── subscription.php
    │   └── orders.php
    └── user/
        └── profile.php
```

---

## Quick Setup

### 1. Database
```bash
mysql -u root -p < schema.sql
```

### 2. Environment Variables
Set these in your server environment (`.env` or hosting panel):

```
JWT_SECRET=your_64_char_random_secret_here
JWT_REFRESH_SECRET=your_other_64_char_random_secret_here
DB_HOST=localhost
DB_NAME=storyverse
DB_USER=sv_user
DB_PASS=your_db_password
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

**Never commit secrets to git.**

### 3. Stripe Setup

#### a) Create Products & Prices in Stripe Dashboard:
| Plan | Price ID to use |
|------|----------------|
| Explorer (£10.99/mo) | `price_explorer_monthly_id` |
| Adventurer (£40.99/mo) | `price_adventurer_monthly_id` |
| Unlimited (£99.99/mo) | `price_unlimited_monthly_id` |

Update `api/payments/create-subscription.php` with your real Price IDs.

#### b) Set Publishable Key in JS:
In `js/reader-dashboard.js` and `js/browse.js`:
```js
stripeInstance = Stripe('pk_live_YOUR_PUBLISHABLE_KEY');
```

#### c) Register Webhook:
Stripe Dashboard → Webhooks → Add endpoint:
```
https://yourdomain.com/api/payments/webhook.php
```
Listen for:
- `checkout.session.completed`
- `customer.subscription.deleted`
- `payment_intent.succeeded`

#### d) Stripe Connect (Creator Payouts):
Enable Stripe Connect in your Stripe Dashboard. When creators connect their bank, use the Connect OAuth flow to get their `stripe_account_id` and store it in `creator_bank_accounts`.

### 4. PHP Configuration (php.ini / .htaccess)
```apache
# .htaccess in root
Options -Indexes
Header always set X-Content-Type-Options nosniff
Header always set X-Frame-Options DENY
Header always set Referrer-Policy strict-origin-when-cross-origin

# Route all /api/ requests to PHP
RewriteEngine On
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^api/(.*)$ api/$1 [L]
```

### 5. HTTPS
Use Let's Encrypt (certbot) or your host's SSL. **HTTPS is mandatory** for Stripe and JWT security.

---

## Security Architecture

| Threat | Mitigation |
|--------|-----------|
| Session hijacking | Short-lived JWT (15 min) + rotating refresh tokens |
| CSRF | `X-Requested-With: XMLHttpRequest` header required on all API calls |
| XSS | All output sanitised with `htmlspecialchars`; Content-Security-Policy header |
| SQL Injection | PDO prepared statements throughout |
| Brute force | Per-IP rate limiting on login (10/5min) and register (5/10min) |
| Token theft | Access tokens in sessionStorage (cleared on tab close) |
| Replay attacks | JTI (unique token ID) in every JWT payload |
| Stale webhooks | Stripe signature + 5-minute timestamp check |
| Direct PHP access | All sensitive logic behind `requireAuth()` + role checks |

---

## Payment Flow

### Reader Subscription
```
Reader selects plan → create-subscription.php →
Stripe Checkout Session → Stripe processes payment →
Webhook: checkout.session.completed → Update user.plan in DB
```

### Episode Purchase (PAYG)
```
Reader clicks unlock → buy-episode.php →
PaymentIntent created (price × rating multiplier) →
Stripe.js confirmCardPayment() →
Webhook: payment_intent.succeeded →
  - Record order (gross, platform 2.5%, creator 97.5%)
  - Credit creator wallet
  - Unlock episode for reader
```

### Creator Payout
```
Creator clicks withdraw → payout.php →
Stripe Transfer to creator's Connect account →
Deduct from creator_wallets →
Record in creator_payouts
```

---

## Fee Structure

| Transaction | Platform | Creator |
|-------------|----------|---------|
| Any episode purchase | 2.5% | 97.5% |
| PAYG multiplier | — | Creator keeps all premium |
| Subscription revenue | Per creator plan | Net of plan fee |

---

## Extending the Platform

### Add Text-to-Speech (TTS)
1. In `api/reader/tts.php`: Call Google TTS / ElevenLabs API with episode content + voice style
2. Return audio URL or stream
3. In `reader-dashboard.js`: Replace `setInterval` player with `<audio>` element pointing to TTS endpoint

### Add Cover Image Upload
1. Use `move_uploaded_file()` in `api/creator/upload.php`
2. Store path in `episodes.cover_url`
3. Serve via CDN (e.g. Cloudflare R2, AWS S3)

### Admin Panel
Create `admin-dashboard.html` with routes protected by `requireRole($auth, 'admin')` in PHP.
Track `platform_earnings` table for revenue reporting.
