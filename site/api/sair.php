<?php
declare(strict_types=1);

// Fecha a sessão da conta.
require __DIR__ . '/comum.php';

exigirMetodo('POST');
iniciarSessao();
$_SESSION = [];
$p = session_get_cookie_params();
setcookie(session_name(), '', [
    'expires' => time() - 3600,
    'path' => $p['path'],
    'secure' => $p['secure'],
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_destroy();
responder(['ok' => true]);
