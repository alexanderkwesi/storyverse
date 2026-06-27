<?php
// ============================================================
//  STORYVERSE — api/auth/refresh.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';

sendSecurityHeaders();
requireXHR();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);

$data         = getJSON();
$refreshToken = $data['refresh_token'] ?? '';
if (!$refreshToken) jsonError('No refresh token', 401);

$payload = verifyJWT($refreshToken, JWT_REFRESH_SECRET);
if (!$payload || ($payload['type'] ?? '') !== 'refresh') jsonError('Invalid refresh token', 401);

$userId    = (int) ($payload['sub'] ?? 0);
$tokenHash = hash('sha256', $refreshToken);

$db   = getDB();
$row  = $db->prepare('SELECT id FROM refresh_tokens WHERE user_id=? AND token_hash=? AND expires_at > NOW() AND revoked=0 LIMIT 1');
$row->execute([$userId, $tokenHash]);
if (!$row->fetch()) jsonError('Token revoked or expired', 401);

$user = $db->prepare('SELECT id,first_name,last_name,pen_name,email,role,plan,status FROM users WHERE id=? LIMIT 1');
$user->execute([$userId]);
$u = $user->fetch();
if (!$u || $u['status'] !== 'active') jsonError('Account inactive', 401);

// Rotate: revoke old, issue new
$db->prepare('UPDATE refresh_tokens SET revoked=1 WHERE token_hash=?')->execute([$tokenHash]);
$newRefresh = createJWT(['sub' => $userId, 'type' => 'refresh'], JWT_REFRESH_SECRET, JWT_REFRESH_EXPIRY);
$db->prepare('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?,?,FROM_UNIXTIME(?))')
   ->execute([$userId, hash('sha256', $newRefresh), time() + JWT_REFRESH_EXPIRY]);

$accessToken = createJWT([
    'sub'   => $u['id'],   'email' => $u['email'],
    'role'  => $u['role'], 'plan'  => $u['plan'],
    'first' => $u['first_name'], 'last' => $u['last_name'],
    'pen_name' => $u['pen_name'] ?? null,
], JWT_SECRET, JWT_EXPIRY);

jsonSuccess(['access_token' => $accessToken, 'refresh_token' => $newRefresh]);
