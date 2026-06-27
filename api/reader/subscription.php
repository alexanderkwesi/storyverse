<?php
// ============================================================
//  STORYVERSE — api/reader/subscription.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth();
$uid  = $auth['sub'];
$db   = getDB();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = getJSON();
    $plan = $data['plan'] ?? '';
    if ($plan === 'free') {
        $db->prepare('UPDATE users SET plan=\'free\' WHERE id=?')->execute([$uid]);
        // Cancel Stripe subscription if exists
        $stripeRow = $db->prepare('SELECT stripe_subscription_id FROM users WHERE id=?');
        $stripeRow->execute([$uid]);
        $sid = $stripeRow->fetch()['stripe_subscription_id'] ?? null;
        if ($sid) {
            $ch = curl_init("https://api.stripe.com/v1/subscriptions/$sid");
            curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_CUSTOMREQUEST=>'DELETE', CURLOPT_USERPWD=>STRIPE_SECRET.':']);
            curl_exec($ch); curl_close($ch);
        }
        jsonSuccess();
    }
    jsonError('Use checkout for paid plans');
}

// GET
$row = $db->prepare('SELECT plan, stripe_customer_id, next_billing_date, payg_balance_pence FROM users WHERE id=?');
$row->execute([$uid]);
$user = $row->fetch();

$used = $db->prepare('SELECT COUNT(*) AS n FROM unlocked_episodes WHERE user_id=? AND MONTH(unlocked_at)=MONTH(NOW()) AND YEAR(unlocked_at)=YEAR(NOW())');
$used->execute([$uid]);
$episodesUsed = (int)$used->fetch()['n'];

jsonSuccess([
    'plan'          => $user['plan'] ?? 'free',
    'episodes_used' => $episodesUsed,
    'next_billing'  => $user['next_billing_date'] ?? null,
    'payg_balance'  => (int)($user['payg_balance_pence'] ?? 0),
]);
