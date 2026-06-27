<?php
// ============================================================
//  STORYVERSE — api/payments/buy-episode.php
//  Reader purchases a single episode (PAYG or topped-up credit)
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';

sendSecurityHeaders(); requireXHR();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);

$auth = requireAuth();
$data = getJSON();
$epId = (int) ($data['episode_id'] ?? 0);
if (!$epId) jsonError('Invalid episode');

$db  = getDB();
$uid = $auth['sub'];

// Check not already unlocked
$chk = $db->prepare('SELECT id FROM unlocked_episodes WHERE user_id=? AND episode_id=? LIMIT 1');
$chk->execute([$uid, $epId]);
if ($chk->fetch()) jsonError('Episode already unlocked');

// Get episode details
$ep = $db->prepare('SELECT e.*, s.user_id AS creator_id, s.title AS story_title FROM episodes e JOIN stories s ON e.story_id=s.id WHERE e.id=? AND e.status=\'published\'');
$ep->execute([$epId]);
$episode = $ep->fetch();
if (!$episode) jsonError('Episode not found');

$priceInPence = (int) round($episode['price'] * 100);

// Apply PAYG rating multiplier
$ratingRow = $db->prepare('SELECT AVG(rating) AS avg_r FROM reviews WHERE episode_id=?');
$ratingRow->execute([$epId]);
$rating = (float) ($ratingRow->fetch()['avg_r'] ?? 0);
$multiplier = paygMultiplier($rating);
$paygPrice  = (int) round($priceInPence * $multiplier);

// Create Stripe PaymentIntent
$ch = curl_init('https://api.stripe.com/v1/payment_intents');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_USERPWD        => STRIPE_SECRET . ':',
    CURLOPT_POSTFIELDS     => http_build_query([
        'amount'      => $paygPrice,
        'currency'    => 'gbp',
        'metadata[episode_id]' => $epId,
        'metadata[buyer_id]'   => $uid,
        'metadata[type]'       => 'episode',
        'description' => "StoryVerse: {$episode['story_title']} Ep.{$episode['episode_number']}",
        'automatic_payment_methods[enabled]' => 'true',
    ])
]);
$res      = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$pi = json_decode($res, true);
if ($httpCode !== 200 || empty($pi['client_secret'])) {
    error_log("Stripe PI error: $res");
    jsonError('Payment service unavailable', 503);
}

jsonSuccess([
    'client_secret' => $pi['client_secret'],
    'amount'        => $paygPrice,
    'price_gbp'     => number_format($paygPrice / 100, 2),
]);

function paygMultiplier(float $r): float {
    if ($r >= 4.5) return 2.0;
    if ($r >= 4.0) return 1.5;
    if ($r >= 3.0) return 1.25;
    return 1.0;
}
