<?php
// ============================================================
//  STORYVERSE — api/reader/library.php
//  Returns all unlocked episodes for reader + their progress
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth();
$uid  = $auth['sub'];
$db   = getDB();

$eps = $db->prepare('
    SELECT e.id, e.episode_number, e.episode_title, e.price, e.content,
           s.title AS story_title, s.genre,
           CONCAT(u.first_name, \' \', u.last_name) AS author_name,
           COALESCE(p.progress_pct, 0) AS progress
    FROM unlocked_episodes ue
    JOIN episodes e ON ue.episode_id = e.id
    JOIN stories s ON e.story_id = s.id
    JOIN users u ON s.user_id = u.id
    LEFT JOIN reading_progress p ON p.user_id = ue.user_id AND p.episode_id = e.id
    WHERE ue.user_id = ?
    ORDER BY ue.unlocked_at DESC
');
$eps->execute([$uid]);
jsonSuccess(['episodes' => $eps->fetchAll()]);
