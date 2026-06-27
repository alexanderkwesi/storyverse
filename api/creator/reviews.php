<?php
// ============================================================
//  STORYVERSE — api/creator/reviews.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$db   = getDB();

$avg = $db->prepare('SELECT ROUND(AVG(r.rating),1) AS a FROM reviews r JOIN episodes e ON r.episode_id=e.id WHERE e.creator_id=?');
$avg->execute([$uid]);
$avgRating = $avg->fetch()['a'] ?? null;

$peer = $db->prepare('SELECT COUNT(*) AS n FROM reviews r JOIN episodes e ON r.episode_id=e.id JOIN users u ON r.user_id=u.id WHERE e.creator_id=? AND u.role=\'creator\'');
$peer->execute([$uid]);
$peerCount = (int)$peer->fetch()['n'];

$reader = $db->prepare('SELECT COUNT(*) AS n FROM reviews r JOIN episodes e ON r.episode_id=e.id JOIN users u ON r.user_id=u.id WHERE e.creator_id=? AND u.role=\'reader\'');
$reader->execute([$uid]);
$readerCount = (int)$reader->fetch()['n'];

$reviews = $db->prepare('
    SELECT r.id, r.rating, r.body, r.created_at,
           CONCAT(u.first_name,\' \',SUBSTRING(u.last_name,1,1),\'.\') AS reviewer_name,
           u.role AS reviewer_type, e.episode_title
    FROM reviews r
    JOIN users u ON r.user_id = u.id
    JOIN episodes e ON r.episode_id = e.id
    WHERE e.creator_id = ?
    ORDER BY r.created_at DESC
    LIMIT 50
');
$reviews->execute([$uid]);

jsonSuccess([
    'avg_rating'   => $avgRating,
    'peer_count'   => $peerCount,
    'reader_count' => $readerCount,
    'reviews'      => $reviews->fetchAll(),
]);
