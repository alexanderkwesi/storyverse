<?php
// ============================================================
//  STORYVERSE — api/reader/progress.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
$auth = requireAuth();
$uid  = $auth['sub'];
$data = getJSON();
$db   = getDB();
$epId = (int)($data['episode_id'] ?? 0);
$pct  = min(100, max(0, (float)($data['progress'] ?? 0)));
if (!$epId) jsonError('Invalid episode');
// Verify ownership
$own = $db->prepare('SELECT id FROM unlocked_episodes WHERE user_id=? AND episode_id=?');
$own->execute([$uid, $epId]);
if (!$own->fetch()) jsonError('Episode not unlocked', 403);
$db->prepare('
    INSERT INTO reading_progress (user_id, episode_id, progress_pct, updated_at)
    VALUES (?,?,?,NOW())
    ON DUPLICATE KEY UPDATE progress_pct=VALUES(progress_pct), updated_at=NOW()
')->execute([$uid, $epId, $pct]);
jsonSuccess();
