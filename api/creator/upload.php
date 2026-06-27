<?php
// ============================================================
//  STORYVERSE — api/creator/upload.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
$auth = requireAuth(); requireRole($auth, 'creator');
$uid  = $auth['sub'];
$data = getJSON();
$db   = getDB();

$epTitle  = clean($data['episode_title'] ?? '');
$content  = $data['content'] ?? '';
$price    = round((float)($data['price'] ?? 0), 2);
$epNum    = (int)($data['episode_number'] ?? 1);
$status   = in_array($data['status']??'draft', ['published','draft']) ? $data['status'] : 'draft';

if (!$epTitle || !$content)     jsonError('Episode title and content are required');
if ($price < 0.49)              jsonError('Minimum price is £0.49');
if (str_word_count($content) < 100) jsonError('Episode must be at least 100 words');

// Create or find story
if (isset($data['story_id']) && (int)$data['story_id'] > 0) {
    $sid  = (int)$data['story_id'];
    $chk  = $db->prepare('SELECT id FROM stories WHERE id=? AND user_id=?');
    $chk->execute([$sid, $uid]);
    if (!$chk->fetch()) jsonError('Story not found');
} else {
    $stitle = clean($data['story_title'] ?? '');
    $genre  = clean($data['genre'] ?? '');
    $desc   = clean($data['description'] ?? '');
    if (!$stitle) jsonError('Story title required');
    $db->prepare('INSERT INTO stories (user_id, title, genre, description, status, created_at) VALUES (?,?,?,?,\'active\',NOW())')
       ->execute([$uid, $stitle, $genre, $desc]);
    $sid = (int)$db->lastInsertId();
}

// Check episode number uniqueness
$dupChk = $db->prepare('SELECT id FROM episodes WHERE story_id=? AND episode_number=?');
$dupChk->execute([$sid, $epNum]);
if ($dupChk->fetch()) jsonError("Episode number $epNum already exists in this story");

$db->prepare('INSERT INTO episodes (story_id, creator_id, episode_number, episode_title, content, price, status, created_at) VALUES (?,?,?,?,?,?,?,NOW())')
   ->execute([$sid, $uid, $epNum, $epTitle, $content, $price, $status]);

jsonSuccess(['episode_id' => (int)$db->lastInsertId()]);
