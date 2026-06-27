<?php
// ============================================================
//  STORYVERSE — api/user/profile.php
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';
sendSecurityHeaders(); requireXHR();
$auth = requireAuth();
$uid  = $auth['sub'];
$db   = getDB();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = getJSON();
    $sets = []; $params = [];

    if (isset($data['pen_name']))    { $sets[] = 'pen_name=?';    $params[] = clean($data['pen_name']); }
    if (isset($data['bio']))         { $sets[] = 'bio=?';         $params[] = clean($data['bio']); }
    if (isset($data['genre']))       { $sets[] = 'genre_spec=?';  $params[] = clean($data['genre']); }
    if (isset($data['social']))      { $sets[] = 'social_url=?';  $params[] = filter_var($data['social'], FILTER_VALIDATE_URL) ?: null; }
    if (isset($data['display_name'])){ $sets[] = 'display_name=?';$params[] = clean($data['display_name']); }
    if (isset($data['voice_pref']))  { $sets[] = 'voice_pref=?';  $params[] = clean($data['voice_pref']); }

    if (isset($data['email'])) {
        $email = filter_var($data['email'], FILTER_VALIDATE_EMAIL);
        if (!$email) jsonError('Invalid email');
        // Check uniqueness
        $chk = $db->prepare('SELECT id FROM users WHERE email=? AND id!=?');
        $chk->execute([$email, $uid]);
        if ($chk->fetch()) jsonError('Email already in use');
        $sets[] = 'email=?'; $params[] = $email;
    }

    if (!empty($data['password'])) {
        if (strlen($data['password']) < 8) jsonError('Password must be at least 8 characters');
        $sets[] = 'password_hash=?'; $params[] = password_hash($data['password'], PASSWORD_BCRYPT, ['cost'=>12]);
    }

    if (isset($data['plan'])) {
        $allowed = ['free','explorer','adventurer','unlimited','payg','basic','standard','pro'];
        if (!in_array($data['plan'], $allowed)) jsonError('Invalid plan');
        $sets[] = 'plan=?'; $params[] = $data['plan'];
    }

    if (!$sets) jsonSuccess(); // nothing to do
    $params[] = $uid;
    $db->prepare('UPDATE users SET ' . implode(',', $sets) . ' WHERE id=?')->execute($params);
    jsonSuccess();
}

// GET
$row = $db->prepare('SELECT first_name,last_name,pen_name,display_name,email,bio,genre_spec AS genre,social_url AS social,voice_pref,plan,role FROM users WHERE id=?');
$row->execute([$uid]);
$user = $row->fetch();
if (!$user) jsonError('User not found', 404);
jsonSuccess($user);
