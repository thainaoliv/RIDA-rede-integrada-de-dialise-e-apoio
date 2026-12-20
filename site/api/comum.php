<?php
declare(strict_types=1);

// Funções usadas por todos os arquivos da API.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

// Responde em JSON e encerra.
function responder(array $dados, int $codigo = 200): never
{
    http_response_code($codigo);
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// Só aceita o método pedido (GET ou POST).
function exigirMetodo(string $metodo): void
{
    if ($_SERVER['REQUEST_METHOD'] !== $metodo) {
        responder(['erro' => 'Método não permitido.'], 405);
    }
}

// Lê o corpo da requisição em JSON. Se não for JSON válido, devolve [].
function lerJson(): array
{
    $dados = json_decode((string) file_get_contents('php://input'), true);
    return is_array($dados) ? $dados : [];
}

// Abre a sessão: a memória do servidor que lembra quem entrou.
// O cookie só leva um código; os dados da conta ficam no servidor.
function iniciarSessao(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $https = ($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off';
    session_name('sira');
    session_set_cookie_params([
        'lifetime' => 0,          // some ao fechar o navegador
        'path' => '/',
        'secure' => $https,       // só viaja por HTTPS (cadeado)
        'httponly' => true,       // o JavaScript não consegue ler
        'samesite' => 'Lax',      // outro site não consegue usar
    ]);
    session_start();
}

// Confere no servidor se há login e, se pedido, o perfil. Devolve a conta.
function exigirConta(?string $perfil = null): array
{
    iniciarSessao();
    $conta = $_SESSION['conta'] ?? null;
    if (!is_array($conta)) {
        responder(['erro' => 'Entre no sistema.'], 401);
    }
    if ($perfil !== null && $conta['perfil'] !== $perfil) {
        responder(['erro' => 'Esta conta não pode fazer isso.'], 403);
    }
    return $conta;
}
