<?php
// ============================================================
//  STORYVERSE — api/creator/inventory.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$db   = getDB();

$eps = $db->prepare('
    SELECT e.id, e.episode_number, e.episode_title, e.price, e.status,
           s.title AS story_title, s.genre,
           COUNT(DISTINCT o.id) AS sales,
           ROUND(AVG(r.rating),1) AS avg_rating,
           e.subscription_included
    FROM episodes e
    JOIN stories s ON e.story_id = s.id
    LEFT JOIN orders o ON o.episode_id = e.id
    LEFT JOIN reviews r ON r.episode_id = e.id
    WHERE e.creator_id = ?
    GROUP BY e.id
    ORDER BY s.title, e.episode_number
');
$eps->execute([$uid]);
jsonSuccess(['episodes' => $eps->fetchAll()]);
