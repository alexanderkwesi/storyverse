<?php
// ============================================================
//  STORYVERSE — api/creator/orders.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$db   = getDB();

$orders = $db->prepare('
    SELECT o.id, o.gross_pence/100 AS gross, o.platform_fee_pence/100 AS platform_fee,
           o.creator_earning_pence/100 AS creator_earning, o.status, o.created_at,
           e.episode_title, CONCAT(u.first_name,\' \',SUBSTRING(u.last_name,1,1),\'.\') AS buyer_name
    FROM orders o
    JOIN episodes e ON o.episode_id = e.id
    JOIN users u ON o.buyer_id = u.id
    WHERE o.creator_id = ?
    ORDER BY o.created_at DESC
    LIMIT 100
');
$orders->execute([$uid]);
jsonSuccess(['orders' => $orders->fetchAll()]);
