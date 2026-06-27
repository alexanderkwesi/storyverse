<?php
// ============================================================
//  STORYVERSE — api/creator/stats.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$db   = getDB();

$earnings = $db->prepare('SELECT COALESCE(SUM(creator_earning_pence),0)/100 AS total FROM orders WHERE creator_id=? AND MONTH(created_at)=MONTH(NOW()) AND YEAR(created_at)=YEAR(NOW())');
$earnings->execute([$uid]);
$earningsMonth = (float) $earnings->fetch()['total'];

$sold = $db->prepare('SELECT COUNT(*) AS n FROM orders WHERE creator_id=?');
$sold->execute([$uid]);
$episodesSold = (int) $sold->fetch()['n'];

$stories = $db->prepare('SELECT COUNT(DISTINCT story_id) AS n FROM episodes WHERE creator_id=? AND status=\'published\'');
$stories->execute([$uid]);
$storyCount = (int) $stories->fetch()['n'];

$rating = $db->prepare('SELECT AVG(r.rating) AS avg_r FROM reviews r JOIN episodes e ON r.episode_id=e.id WHERE e.creator_id=?');
$rating->execute([$uid]);
$avgRating = round((float)$rating->fetch()['avg_r'], 1) ?: null;

$followers = $db->prepare('SELECT COUNT(*) AS n FROM follows WHERE creator_id=?');
$followers->execute([$uid]);
$followerCount = (int)$followers->fetch()['n'];

$recentSales = $db->prepare('
    SELECT o.created_at, o.creator_earning_pence/100 AS amount,
           e.episode_title, CONCAT(u.first_name,\' \',SUBSTRING(u.last_name,1,1),\'.\') AS buyer_name
    FROM orders o
    JOIN episodes e ON o.episode_id=e.id
    JOIN users u ON o.buyer_id=u.id
    WHERE o.creator_id=?
    ORDER BY o.created_at DESC LIMIT 10
');
$recentSales->execute([$uid]);

$topStories = $db->prepare('
    SELECT s.title, COALESCE(SUM(o.creator_earning_pence),0)/100 AS revenue
    FROM orders o JOIN episodes e ON o.episode_id=e.id JOIN stories s ON e.story_id=s.id
    WHERE o.creator_id=?
    GROUP BY s.id ORDER BY revenue DESC LIMIT 5
');
$topStories->execute([$uid]);

jsonSuccess([
    'earnings_month' => $earningsMonth,
    'episodes_sold'  => $episodesSold,
    'story_count'    => $storyCount,
    'avg_rating'     => $avgRating,
    'followers'      => $followerCount,
    'recent_sales'   => $recentSales->fetchAll(),
    'top_stories'    => $topStories->fetchAll(),
]);
