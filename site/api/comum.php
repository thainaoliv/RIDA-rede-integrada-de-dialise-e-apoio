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
// Nunca mostra senha nem a mensagem original do banco: só o número do erro.
// Erro ao conectar traz o número do MySQL em getCode(); erro numa consulta traz o código
// geral (SQLSTATE, como 42S02) em getCode() e o número do MySQL em errorInfo[1].
function motivoDoBanco(Throwable $e): string
{
    if ($e instanceof ConfiguracaoInvalida) {
        return $e->getMessage();
    }
    if (!($e instanceof PDOException)) {
        return $e instanceof RuntimeException
            ? 'O arquivo sira-config.php não foi encontrado fora do public_html.'
            : 'Erro no servidor. Tente de novo em alguns instantes.';
    }
    $geral = (string) ($e->errorInfo[0] ?? $e->getCode());
    $numero = (string) ($e->errorInfo[1] ?? $e->getCode());
    return match (true) {
        $numero === '1045' => 'O usuário ou a senha do banco no sira-config.php não conferem.',
        $numero === '1044', $numero === '1049' => 'O nome do banco no sira-config.php está errado, ou o usuário não foi ligado ao banco.',
        $numero === '2002', $numero === '2005' => 'O host no sira-config.php está errado (na HostGator é localhost).',
        $numero === '1040', $numero === '1203', $numero === '1226' => 'O banco está com muitas conexões agora. Espere um minuto e tente de novo.',
        $numero === '2006', $numero === '2013', $numero === '4031' => 'A conexão com o banco caiu. Tente de novo.',
        $numero === '1205', $numero === '1213' => 'O banco estava ocupado com outro pedido. Tente de novo.',
        $geral === '42S02', $numero === '1146' => 'Falta uma tabela no banco. Importe os arquivos de banco/ que ainda faltam (o mais novo é 9-avisos.sql).',
        $geral === '42S22', $numero === '1054' => 'Falta uma coluna no banco. Importe os arquivos de banco/ que ainda faltam (o mais novo é 8-transporte-no-plano.sql).',
        default => "O banco não respondeu (erro $numero). Tente de novo em alguns instantes.",
    };
}

// Responde que o banco falhou, com o motivo. A mensagem completa vai só para o registro
// de erros do servidor (cPanel → Métricas → Erros), nunca para o navegador.
function falhaDoBanco(Throwable $e): never
{
    if (!($e instanceof ConfiguracaoInvalida)) { // essa já é nossa e não traz nada do arquivo
        error_log(sprintf('SIRA %s: %s %s', $_SERVER['SCRIPT_NAME'] ?? '', get_class($e), $e->getMessage()));
    }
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
