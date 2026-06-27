<?php
// ============================================================
//  STORYVERSE — api/payments/webhook.php
//  Stripe webhook handler — handles subscription + episode purchases
//  Calculates platform fee (2.5%) and credits creator wallet
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';

// Webhooks come directly from Stripe (no XHR/CORS check needed)
header('Content-Type: application/json');

$payload   = file_get_contents('php://input');
$sigHeader = $_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '';

// Verify webhook signature
$event = stripeVerifyWebhook($payload, $sigHeader, STRIPE_WEBHOOK);
if (!$event) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid signature']);
    exit;
}

$db = getDB();

switch ($event['type']) {

    // ---- SUBSCRIPTION ACTIVATED / UPDATED ----
    case 'checkout.session.completed':
        $session = $event['data']['object'];
        $userId  = (int) ($session['metadata']['user_id'] ?? 0);
        $plan    = $session['metadata']['plan'] ?? '';
        if ($userId && $plan) {
            $db->prepare('UPDATE users SET plan=?, stripe_customer_id=? WHERE id=?')
               ->execute([$plan, $session['customer'], $userId]);
        }
        break;

    case 'customer.subscription.deleted':
        $sub    = $event['data']['object'];
        $custId = $sub['customer'];
        $db->prepare("UPDATE users SET plan='free' WHERE stripe_customer_id=?")->execute([$custId]);
        break;

    // ---- EPISODE PURCHASE (one-time payment intent) ----
    case 'payment_intent.succeeded':
        $pi     = $event['data']['object'];
        $meta   = $pi['metadata'] ?? [];
        $epId   = (int) ($meta['episode_id'] ?? 0);
        $buyId  = (int) ($meta['buyer_id'] ?? 0);
        $gross  = (int)  $pi['amount']; // in pence

        if (!$epId || !$buyId) break;

        // Get episode + creator
        $ep = $db->prepare('SELECT e.*, s.user_id AS creator_id FROM episodes e JOIN stories s ON e.story_id=s.id WHERE e.id=?');
        $ep->execute([$epId]);
        $episode = $ep->fetch();
        if (!$episode) break;

        $platformFee   = (int) round($gross * PLATFORM_FEE_PCT);
        $creatorEarns  = $gross - $platformFee;
        $creatorId     = (int) $episode['creator_id'];

        // Record order
        $db->prepare('
            INSERT INTO orders (episode_id, buyer_id, creator_id, gross_pence, platform_fee_pence, creator_earning_pence, stripe_pi_id, status, created_at)
            VALUES (?,?,?,?,?,?,?,\'completed\',NOW())
        ')->execute([$epId, $buyId, $creatorId, $gross, $platformFee, $creatorEarns, $pi['id']]);

        // Unlock episode for buyer
        $db->prepare('INSERT IGNORE INTO unlocked_episodes (user_id, episode_id, unlocked_at) VALUES (?,?,NOW())')
           ->execute([$buyId, $epId]);

        // Credit creator wallet (pence stored, display as pounds)
        $db->prepare('UPDATE creator_wallets SET balance = balance + ? WHERE user_id = ?')
           ->execute([$creatorEarns, $creatorId]);

        break;

    // ---- PAYG TOP-UP SUCCEEDED ----
    case 'payment_intent.succeeded': // duplicate handled above — check metadata type
        break;
}

http_response_code(200);
echo json_encode(['received' => true]);

// ---- Stripe Webhook Signature Verification ----
function stripeVerifyWebhook(string $payload, string $sigHeader, string $secret): array|false {
    if (!$sigHeader) return false;
    $parts     = explode(',', $sigHeader);
    $timestamp = null;
    $signatures = [];
    foreach ($parts as $part) {
        if (str_starts_with($part, 't=')) $timestamp = (int) substr($part, 2);
        if (str_starts_with($part, 'v1=')) $signatures[] = substr($part, 3);
    }
    if (!$timestamp || !$signatures) return false;
    // Reject webhooks older than 5 minutes
    if (abs(time() - $timestamp) > 300) return false;
    $expected = hash_hmac('sha256', "$timestamp.$payload", $secret);
    foreach ($signatures as $sig) {
        if (hash_equals($expected, $sig)) {
            $event = json_decode($payload, true);
            return is_array($event) ? $event : false;
        }
    }
    return false;
}
