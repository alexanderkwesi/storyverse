<?php
// ============================================================
//  STORYVERSE — api/creator/episode-price.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$data = getJSON();
$db   = getDB();
$epId = (int)($data['episode_id'] ?? 0);
if (!$epId) jsonError('Invalid episode');

// Verify ownership
$own = $db->prepare('SELECT id FROM episodes WHERE id=? AND creator_id=?');
$own->execute([$epId, $uid]);
if (!$own->fetch()) jsonError('Episode not found', 404);

$updates = [];
$params  = [];
if (isset($data['price'])) {
    $price = round((float)$data['price'], 2);
    if ($price < 0.49) jsonError('Minimum price is £0.49');
    $updates[] = 'price=?'; $params[] = $price;
}
if (isset($data['subscription_included'])) {
    $updates[] = 'subscription_included=?'; $params[] = (int)(bool)$data['subscription_included'];
}
if (!$updates) jsonError('Nothing to update');
$params[] = $epId;
$db->prepare('UPDATE episodes SET ' . implode(',', $updates) . ' WHERE id=?')->execute($params);
jsonSuccess();
