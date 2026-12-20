<?php
declare(strict_types=1);

// Cada visitante tem uma simulação própria: um código sorteado, guardado em cookie.
// Ela continua a mesma ao trocar de conta (não depende do login), para a pessoa
// aprovar como coordenação e depois ver como clínica. Assim um visitante não
// bagunça o teste do outro.
function simulacao(PDO $db): string
{
    $id = $_COOKIE['sira_sim'] ?? '';
    if (is_string($id) && preg_match('/^[0-9a-f]{32}$/', $id)) {
        $consulta = $db->prepare('SELECT 1 FROM simulacoes WHERE id = ?');
        $consulta->execute([$id]);
        if ($consulta->fetchColumn()) {
            return $id;
        }
    }

    $id = bin2hex(random_bytes(16)); // 32 letras e números sorteados
    $db->prepare('INSERT INTO simulacoes (id) VALUES (?)')->execute([$id]);
    setcookie('sira_sim', $id, [
        'expires' => time() + 30 * 24 * 3600, // 30 dias
        'path' => '/',
        'secure' => usaHttps(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    $_COOKIE['sira_sim'] = $id;
    return $id;
}
