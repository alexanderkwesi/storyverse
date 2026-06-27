<?php
// ============================================================
//  STORYVERSE — api/auth/login.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';

sendSecurityHeaders();
requireXHR();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);

$data = getJSON();
$email    = filter_var($data['email'] ?? '', FILTER_VALIDATE_EMAIL);
$password = $data['password'] ?? '';

if (!$email || strlen($password) < 8) {
    jsonError('Invalid credentials');
}

// Rate limit by IP: max 10 login attempts per 5 minutes
rateLimit('login_' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 10, 300);

$db   = getDB();
$stmt = $db->prepare('SELECT id, first_name, last_name, pen_name, email, password_hash, role, plan, status FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password_hash'])) {
    // Consistent timing to prevent enumeration
    password_verify('dummy', '$2y$10$dummyhashtopreventtimingattacks00000000000000000000000000');
    jsonError('Invalid email or password');
}

if ($user['status'] !== 'active') {
    jsonError('Your account is suspended. Contact support.');
}

// Build JWT payload
$payload = [
    'sub'      => $user['id'],
    'email'    => $user['email'],
    'role'     => $user['role'],
    'plan'     => $user['plan'],
    'first'    => $user['first_name'],
    'last'     => $user['last_name'],
    'pen_name' => $user['pen_name'] ?? null,
];

$accessToken  = createJWT($payload, JWT_SECRET, JWT_EXPIRY);
$refreshToken = createJWT(['sub' => $user['id'], 'type' => 'refresh'], JWT_REFRESH_SECRET, JWT_REFRESH_EXPIRY);

// Store refresh token hash in DB for revocation
$tokenHash = hash('sha256', $refreshToken);
$db->prepare('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, FROM_UNIXTIME(?))')
   ->execute([$user['id'], $tokenHash, time() + JWT_REFRESH_EXPIRY]);

// Update last login
$db->prepare('UPDATE users SET last_login = NOW() WHERE id = ?')->execute([$user['id']]);

jsonSuccess([
    'access_token'  => $accessToken,
    'refresh_token' => $refreshToken,
    'user' => [
        'id'       => $user['id'],
        'first'    => $user['first_name'],
        'last'     => $user['last_name'],
        'email'    => $user['email'],
        'role'     => $user['role'],
        'plan'     => $user['plan'],
        'pen_name' => $user['pen_name'] ?? null,
    ]
]);
