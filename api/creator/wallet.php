<?php
// ============================================================
//  STORYVERSE — api/creator/wallet.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$db   = getDB();

$bal = $db->prepare('SELECT balance FROM creator_wallets WHERE user_id=?');
$bal->execute([$uid]);
$balance = (float)(($bal->fetch()['balance'] ?? 0) / 100);

$payouts = $db->prepare('SELECT amount_pence/100 AS amount, status, method, created_at FROM creator_payouts WHERE user_id=? ORDER BY created_at DESC LIMIT 20');
$payouts->execute([$uid]);

$bank = $db->prepare('SELECT holder_name AS name, bank_name, sort_code, SUBSTRING(account_number,-4) AS last4 FROM creator_bank_accounts WHERE user_id=? LIMIT 1');
$bank->execute([$uid]);
$bankAccount = $bank->fetch() ?: null;

jsonSuccess(['balance' => $balance, 'payouts' => $payouts->fetchAll(), 'bank_account' => $bankAccount]);
