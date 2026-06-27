<?php
// ============================================================
//  STORYVERSE — includes/jwt.php
//  Secure JWT implementation using HMAC-SHA256
// ============================================================

define('JWT_SECRET',       getenv('JWT_SECRET')       ?: 'CHANGE_ME_TO_STRONG_64_CHAR_SECRET_IN_ENV');
define('JWT_REFRESH_SECRET', getenv('JWT_REFRESH_SECRET') ?: 'CHANGE_ME_TO_STRONG_64_CHAR_REFRESH_SECRET_IN_ENV');
define('JWT_EXPIRY',       900);       // 15 minutes
define('JWT_REFRESH_EXPIRY', 2592000); // 30 days
define('DB_HOST',          getenv('DB_HOST')   ?: 'localhost');
define('DB_NAME',          getenv('DB_NAME')   ?: 'storyverse');
define('DB_USER',          getenv('DB_USER')   ?: 'sv_user');
define('DB_PASS',          getenv('DB_PASS')   ?: '');
define('STRIPE_SECRET',    getenv('STRIPE_SECRET_KEY') ?: 'sk_live_YOUR_STRIPE_SECRET_KEY');
define('STRIPE_WEBHOOK',   getenv('STRIPE_WEBHOOK_SECRET') ?: 'whsec_YOUR_WEBHOOK_SECRET');
define('PLATFORM_FEE_PCT', 0.025); // 2.5%

// ---- SECURITY HEADERS ----
function sendSecurityHeaders(): void {
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('X-XSS-Protection: 1; mode=block');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Content-Security-Policy: default-src \'self\'; script-src \'self\' https://js.stripe.com; frame-src https://js.stripe.com');
    // CORS — restrict to your domain in production
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $allowed = ['https://storyverse.com', 'https://www.storyverse.com'];
    if (in_array($origin, $allowed, true)) {
        header("Access-Control-Allow-Origin: $origin");
        header('Access-Control-Allow-Credentials: true');
    }
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
}

// ---- CSRF: require XMLHttpRequest header ----
function requireXHR(): void {
    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'XMLHttpRequest') {
        jsonError('Forbidden', 403);
    }
}

// ---- BASE64URL helpers ----
function b64url_encode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}
function b64url_decode(string $data): string|false {
    return base64_decode(strtr($data, '-_', '+/') . str_repeat('=', 3 - (3 + strlen($data)) % 4));
}

// ---- JWT CREATION ----
function createJWT(array $payload, string $secret, int $expiry): string {
    $header  = b64url_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload['iat'] = time();
    $payload['exp'] = time() + $expiry;
    $payload['jti'] = bin2hex(random_bytes(16)); // unique token ID
    $body    = b64url_encode(json_encode($payload));
    $sig     = b64url_encode(hash_hmac('sha256', "$header.$body", $secret, true));
    return "$header.$body.$sig";
}

// ---- JWT VERIFICATION ----
function verifyJWT(string $token, string $secret): array|false {
    $parts = explode('.', $token);
    if (count($parts) !== 3) return false;
    [$header, $body, $sig] = $parts;
    $expected = b64url_encode(hash_hmac('sha256', "$header.$body", $secret, true));
    if (!hash_equals($expected, $sig)) return false;
    $payload = json_decode((string) b64url_decode($body), true);
    if (!$payload || ($payload['exp'] ?? 0) < time()) return false;
    return $payload;
}

// ---- EXTRACT BEARER TOKEN ----
function getBearerToken(): string|null {
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Bearer\s+(.+)$/i', $h, $m)) return $m[1];
    return null;
}

// ---- REQUIRE AUTH (returns payload) ----
function requireAuth(): array {
    $token = getBearerToken();
    if (!$token) jsonError('Unauthorized', 401);
    $payload = verifyJWT($token, JWT_SECRET);
    if (!$payload) jsonError('Unauthorized', 401);
    return $payload;
}

// ---- REQUIRE ROLE ----
function requireRole(array $payload, string $role): void {
    if (($payload['role'] ?? '') !== $role) jsonError('Forbidden', 403);
}

// ---- DB CONNECTION (PDO) ----
function getDB(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    try {
        $dsn = "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=utf8mb4";
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (PDOException $e) {
        error_log("DB connection failed: " . $e->getMessage());
        jsonError('Service unavailable', 503);
    }
    return $pdo;
}

// ---- JSON HELPERS ----
function jsonSuccess(array $data = []): never {
    echo json_encode(array_merge(['success' => true], $data));
    exit;
}
function jsonError(string $msg, int $code = 400): never {
    http_response_code($code);
    echo json_encode(['error' => $msg]);
    exit;
}

// ---- RATE LIMITING (simple DB-based) ----
function rateLimit(string $key, int $maxAttempts = 5, int $windowSecs = 300): void {
    $db  = getDB();
    $now = time();
    $stmt = $db->prepare('SELECT attempts, window_start FROM rate_limits WHERE `key` = ? LIMIT 1');
    $stmt->execute([$key]);
    $row = $stmt->fetch();

    if (!$row) {
        $db->prepare('INSERT INTO rate_limits (`key`, attempts, window_start) VALUES (?,1,?)')->execute([$key, $now]);
        return;
    }
    if ($now - $row['window_start'] > $windowSecs) {
        $db->prepare('UPDATE rate_limits SET attempts=1, window_start=? WHERE `key`=?')->execute([$now, $key]);
        return;
    }
    if ($row['attempts'] >= $maxAttempts) {
        jsonError('Too many requests. Please wait.', 429);
    }
    $db->prepare('UPDATE rate_limits SET attempts=attempts+1 WHERE `key`=?')->execute([$key]);
}

// ---- INPUT SANITISATION ----
function clean(string $val): string {
    return htmlspecialchars(trim($val), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
function getJSON(): array {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}
