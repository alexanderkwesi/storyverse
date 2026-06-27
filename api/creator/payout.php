<?php
// ============================================================
//  STORYVERSE — api/creator/payout.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$db   = getDB();

// Check balance
$row = $db->prepare('SELECT balance FROM creator_wallets WHERE user_id=?');
$row->execute([$uid]);
$balance = (int)(($row->fetch()['balance'] ?? 0));
if ($balance < 500) jsonError('Minimum payout is £5.00'); // 500 pence

// Check bank account exists
$bank = $db->prepare('SELECT id, stripe_account_id FROM creator_bank_accounts WHERE user_id=? LIMIT 1');
$bank->execute([$uid]);
$bankRow = $bank->fetch();
if (!$bankRow) jsonError('Please add a bank account before requesting a payout');

// For Stripe Connect payouts
if ($bankRow['stripe_account_id']) {
    $ch = curl_init('https://api.stripe.com/v1/transfers');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST           => true,
        CURLOPT_USERPWD        => STRIPE_SECRET . ':',
        CURLOPT_POSTFIELDS     => http_build_query([
            'amount'      => $balance,
            'currency'    => 'gbp',
            'destination' => $bankRow['stripe_account_id'],
            'metadata[creator_id]' => $uid,
        ])
    ]);
    $res  = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code !== 200) { error_log("Stripe transfer error: $res"); jsonError('Payout failed. Contact support.', 503); }
}

// Deduct balance and record payout
$db->prepare('UPDATE creator_wallets SET balance=0 WHERE user_id=?')->execute([$uid]);
$db->prepare('INSERT INTO creator_payouts (user_id, amount_pence, status, method, created_at) VALUES (?,?,\'pending\',\'bank_transfer\',NOW())')->execute([$uid, $balance]);

jsonSuccess(['amount_gbp' => number_format($balance/100, 2)]);
