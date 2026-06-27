<?php
// ============================================================
//  STORYVERSE — api/auth/register.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';

sendSecurityHeaders();
requireXHR();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);

rateLimit('register_' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 5, 600);

$data = getJSON();
$email    = filter_var($data['email'] ?? '', FILTER_VALIDATE_EMAIL);
$password = $data['password'] ?? '';
$first    = clean($data['first'] ?? '');
$last     = clean($data['last'] ?? '');
$role     = in_array($data['role'] ?? '', ['reader','creator']) ? $data['role'] : 'reader';
$plan     = $data['plan'] ?? 'free';
$pen_name = clean($data['pen_name'] ?? '');

// Validate
if (!$email)              jsonError('Invalid email address');
if (strlen($password) < 8) jsonError('Password must be at least 8 characters');
if (!$first || !$last)    jsonError('First and last name are required');

// Validate plan
$readerPlans  = ['free','explorer','adventurer','unlimited','payg'];
$creatorPlans = ['basic','standard','pro'];
$validPlans   = $role === 'creator' ? $creatorPlans : $readerPlans;
if (!in_array($plan, $validPlans)) $plan = $role === 'creator' ? 'basic' : 'free';

$db = getDB();

// Check uniqueness
$exists = $db->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
$exists->execute([$email]);
if ($exists->fetch()) jsonError('An account with this email already exists');

$hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

$stmt = $db->prepare('
    INSERT INTO users (first_name, last_name, pen_name, email, password_hash, role, plan, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, \'active\', NOW())
');
$stmt->execute([$first, $last, $pen_name ?: null, $email, $hash, $role, $plan]);
$userId = (int) $db->lastInsertId();

// Create wallet for creator
if ($role === 'creator') {
    $db->prepare('INSERT INTO creator_wallets (user_id, balance, created_at) VALUES (?, 0, NOW())')->execute([$userId]);
    // Save bank details if provided
    if (!empty($data['bank_details'])) {
        $db->prepare('UPDATE users SET bank_details_raw = ? WHERE id = ?')
           ->execute([clean($data['bank_details']), $userId]);
    }
}

$payload = [
    'sub'      => $userId, 'email' => $email, 'role' => $role,
    'plan'     => $plan,   'first' => $first, 'last' => $last,
    'pen_name' => $pen_name ?: null,
];
$accessToken  = createJWT($payload, JWT_SECRET, JWT_EXPIRY);
$refreshToken = createJWT(['sub' => $userId, 'type' => 'refresh'], JWT_REFRESH_SECRET, JWT_REFRESH_EXPIRY);

$db->prepare('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, FROM_UNIXTIME(?))')
   ->execute([$userId, hash('sha256', $refreshToken), time() + JWT_REFRESH_EXPIRY]);

jsonSuccess([
    'access_token'  => $accessToken,
    'refresh_token' => $refreshToken,
    'user' => compact('email','role','plan','first','last') + ['id' => $userId, 'pen_name' => $pen_name]
]);
