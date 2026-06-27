<?php
// ============================================================
//  STORYVERSE — api/reader/orders.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth();
$uid  = $auth['sub'];
$db   = getDB();

$orders = $db->prepare('
    SELECT o.id, o.gross_pence AS amount, o.created_at, o.status,
           e.id AS episode_id, e.episode_number, e.episode_title,
           s.title AS story_title,
           CONCAT(u.first_name,\' \',u.last_name) AS author_name
    FROM orders o
    JOIN episodes e ON o.episode_id = e.id
    JOIN stories s ON e.story_id = s.id
    JOIN users u ON s.user_id = u.id
    WHERE o.buyer_id = ?
    ORDER BY o.created_at DESC
    LIMIT 100
');
$orders->execute([$uid]);
jsonSuccess(['orders' => $orders->fetchAll()]);
