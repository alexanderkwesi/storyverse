<?php
// ============================================================
//  STORYVERSE — api/creator/bank.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$data = getJSON();
$db   = getDB();

$holder  = clean($data['holder_name'] ?? '');
$sort    = preg_replace('/[^0-9\-]/', '', $data['sort_code'] ?? '');
$accNum  = preg_replace('/[^0-9]/', '', $data['account_number'] ?? '');
$bank    = clean($data['bank_name'] ?? '');

if (!$holder || !$sort || !$accNum) jsonError('All bank fields are required');
if (!preg_match('/^\d{2}-\d{2}-\d{2}$/', $sort)) jsonError('Invalid sort code format (00-00-00)');
if (strlen($accNum) !== 8) jsonError('Account number must be 8 digits');

// Upsert bank record (encrypt account number in production with openssl_encrypt)
$db->prepare('
    INSERT INTO creator_bank_accounts (user_id, holder_name, sort_code, account_number, bank_name, created_at)
    VALUES (?,?,?,?,?,NOW())
    ON DUPLICATE KEY UPDATE holder_name=VALUES(holder_name), sort_code=VALUES(sort_code),
    account_number=VALUES(account_number), bank_name=VALUES(bank_name)
')->execute([$uid, $holder, $sort, $accNum, $bank]);

jsonSuccess();

// ============================================================
//  STORYVERSE — api/creator/episode-price.php  (included below)
// ============================================================
// (Separate file in production — shown here for brevity)
