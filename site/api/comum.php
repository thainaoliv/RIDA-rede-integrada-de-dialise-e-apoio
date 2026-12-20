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

// Explica por que o banco falhou, para ajudar a corrigir.
// Nunca mostra senha nem a mensagem original do banco.
function motivoDoBanco(Throwable $e): string
{
    $codigo = (string) $e->getCode();
    return match (true) {
        $e instanceof ConfiguracaoInvalida => $e->getMessage(),
        $e instanceof RuntimeException && !($e instanceof PDOException) => 'O arquivo sira-config.php não foi encontrado fora do public_html.',
        $codigo === '1045' => 'O usuário ou a senha do banco no sira-config.php não conferem.',
        $codigo === '1044', $codigo === '1049' => 'O nome do banco no sira-config.php está errado, ou o usuário não foi ligado ao banco.',
        $codigo === '2002', $codigo === '2005' => 'O host no sira-config.php está errado (na HostGator é localhost).',
        $codigo === '42S02' => 'Falta uma tabela no banco. Confira se todos os arquivos de banco/ foram importados.',
        $codigo === '42S22' => 'Falta uma coluna no banco. Importe os arquivos de banco/ que ainda faltam (o mais novo é 7-datas-da-parada.sql).',
        default => 'O banco não respondeu.',
    };
}

// Responde que o banco falhou, com o motivo.
function falhaDoBanco(Throwable $e): never
{
    responder(['erro' => 'banco', 'motivo' => motivoDoBanco($e)], 503);
}

// O site está sendo aberto com cadeado (HTTPS)?
function usaHttps(): bool
{
    return ($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off';
}

// Abre a sessão: a memória do servidor que lembra quem entrou.
// O cookie só leva um código; os dados da conta ficam no servidor.
function iniciarSessao(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_name('sira');
    session_set_cookie_params([
        'lifetime' => 0,          // some ao fechar o navegador
        'path' => '/',
        'secure' => usaHttps(),   // só viaja por HTTPS (cadeado)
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
