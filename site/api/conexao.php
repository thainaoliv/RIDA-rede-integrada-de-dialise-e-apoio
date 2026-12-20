<?php
declare(strict_types=1);

// Abre a ligação com o banco. A senha fica em sira-config.php, fora do public_html.
// O arquivo é procurado subindo de pasta em pasta a partir desta, então o site
// funciona tanto em public_html quanto em uma subpasta.
function banco(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $pasta = __DIR__;
    $arquivo = null;
    for ($i = 0; $i < 10; $i++) {
        if (is_file($pasta . '/sira-config.php')) {
            $arquivo = $pasta . '/sira-config.php';
            break;
        }
        $acima = dirname($pasta);
        if ($acima === $pasta) {
            break;
        }
        $pasta = $acima;
    }
    if ($arquivo === null) {
        throw new RuntimeException('sira-config.php não encontrado');
    }

    $c = require $arquivo;
    $pdo = new PDO(
        "mysql:host={$c['host']};dbname={$c['banco']};charset=utf8mb4",
        $c['usuario'],
        $c['senha'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,      // erro vira exceção, não passa em silêncio
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, // linhas como ['coluna' => valor]
            PDO::ATTR_EMULATE_PREPARES => false,              // consultas preparadas de verdade, no banco
        ]
    );
    return $pdo;
}
