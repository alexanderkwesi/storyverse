<?php
// ============================================================
//  STORYVERSE — api/payments/create-subscription.php
//  Creates Stripe Checkout session for reader subscription
// ============================================================
require_once __DIR__ . '/../../includes/jwt.php';

sendSecurityHeaders();
requireXHR();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);

$auth = requireAuth();
$data = getJSON();
$plan = $data['plan'] ?? '';

// Stripe Price IDs — create these in your Stripe Dashboard
$PRICE_IDS = [
    'explorer'   => 'price_explorer_monthly_id',
    'adventurer' => 'price_adventurer_monthly_id',
    'unlimited'  => 'price_unlimited_monthly_id',
];

if (!isset($PRICE_IDS[$plan])) jsonError('Invalid plan');

$userId = $auth['sub'];
$email  = $auth['email'];

// Call Stripe API
$ch = curl_init('https://api.stripe.com/v1/checkout/sessions');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_USERPWD        => STRIPE_SECRET . ':',
    CURLOPT_POSTFIELDS     => http_build_query([
        'mode'                               => 'subscription',
        'customer_email'                     => $email,
        'line_items[0][price]'               => $PRICE_IDS[$plan],
        'line_items[0][quantity]'            => 1,
        'success_url'                        => 'https://storyverse.com/reader-dashboard.html?sub=success',
        'cancel_url'                         => 'https://storyverse.com/reader-dashboard.html?sub=cancelled',
        'metadata[user_id]'                  => $userId,
        'metadata[plan]'                     => $plan,
        'subscription_data[metadata][plan]'  => $plan,
        'subscription_data[metadata][uid]'   => $userId,
    ])
]);
$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$session = json_decode($response, true);
if ($httpCode !== 200 || empty($session['url'])) {
    error_log("Stripe checkout error: $response");
    jsonError('Payment service unavailable', 503);
}

jsonSuccess(['checkout_url' => $session['url']]);
