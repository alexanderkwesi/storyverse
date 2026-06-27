<?php
// ============================================================
//  STORYVERSE — api/reader/review.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
$auth = requireAuth();
$uid  = $auth['sub'];
$data = getJSON();
$db   = getDB();
$epId   = (int)($data['episode_id'] ?? 0);
$rating = (int)($data['rating'] ?? 0);
$body   = clean($data['body'] ?? '');
if (!$epId || $rating < 1 || $rating > 5) jsonError('Invalid review data');
// Must have unlocked
$own = $db->prepare('SELECT id FROM unlocked_episodes WHERE user_id=? AND episode_id=?');
$own->execute([$uid, $epId]);
if (!$own->fetch()) jsonError('You must unlock an episode before reviewing', 403);
// One review per user per episode
$db->prepare('
    INSERT INTO reviews (user_id, episode_id, rating, body, created_at)
    VALUES (?,?,?,?,NOW())
    ON DUPLICATE KEY UPDATE rating=VALUES(rating), body=VALUES(body), created_at=NOW()
')->execute([$uid, $epId, $rating, $body]);
jsonSuccess();

// ============================================================
//  STORYVERSE — api/reader/subscription.php
// ============================================================
