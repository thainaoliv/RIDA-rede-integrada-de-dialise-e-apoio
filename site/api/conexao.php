<?php
declare(strict_types=1);

// Erro no conteúdo do sira-config.php. A mensagem explica o que corrigir.
class ConfiguracaoInvalida extends RuntimeException
{
}

// Lê o sira-config.php, que fica fora do public_html (senha do banco e chave da IA).
// O arquivo é procurado subindo de pasta em pasta a partir desta, então o site
// funciona tanto em public_html quanto em uma subpasta.
function configuracao(): array
{
    static $c = null;
    if ($c !== null) {
        return $c;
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

    // Lê o arquivo segurando qualquer texto que ele escreva. Se faltar o <?php,
    // o PHP mostraria o arquivo inteiro, com a senha, para quem abrisse o site.
    ob_start();
    try {
        $c = require $arquivo;
    } catch (ParseError $erro) {
        // Lê o arquivo só para entender o erro; o conteúdo nunca é mostrado.
        $bruto = (string) file_get_contents($arquivo);
        $fim = strrpos($bruto, '];');
        throw new ConfiguracaoInvalida(match (true) {
            str_contains($bruto, '```') => 'O sira-config.php tem as linhas ```php ou ``` copiadas junto. Apague essas linhas: o arquivo começa em <?php e termina em ];',
            $fim !== false && trim(substr($bruto, $fim + 2)) !== '' => 'O sira-config.php tem texto depois de ]; . Apague tudo o que estiver depois.',
            default => 'O sira-config.php tem um erro de digitação. Confira as aspas, as vírgulas e o ]; do fim.',
        });
    } finally {
        $sobra = ob_get_clean();
    }
    // Espaços, linhas em branco e o BOM (marca invisível que alguns editores põem no
    // começo do arquivo) são inofensivos. Qualquer outro texto fora do código não é.
    $sobra = trim((string) $sobra, " \t\n\r\0\x0B\xEF\xBB\xBF");
    if ($sobra !== '' || !is_array($c)) {
        // Explica o problema sem nunca mostrar o conteúdo do arquivo.
        throw new ConfiguracaoInvalida(match (true) {
            str_contains($sobra, '```') => 'O sira-config.php tem as linhas ```php ou ``` copiadas junto. Apague essas linhas: o arquivo começa em <?php e termina em ];',
            str_contains($sobra, 'return') => 'O sira-config.php está sem a linha <?php no começo. A primeira linha do arquivo precisa ser exatamente <?php',
            $sobra !== '' => 'O sira-config.php tem texto antes de <?php ou depois de ]; . Apague tudo o que estiver fora do modelo.',
            default => 'O sira-config.php precisa ter return [ ... ]; com os 4 campos, igual ao modelo.',
        });
    }
    return $c;
}

// Chave da IA (campo chave_ia do sira-config.php), ou null se não houver. Nunca sai do servidor.
function chaveDaIa(): ?string
{
    try {
        $chave = configuracao()['chave_ia'] ?? null;
    } catch (Throwable) {
        return null;
    }
    return is_string($chave) && strlen(trim($chave)) > 20 && !str_contains($chave, 'cole-aqui') ? trim($chave) : null;
}

// Modelo da IA: o do sira-config.php (campo modelo_ia), se houver; senão, o padrão.
function modeloDaIa(string $padrao): string
{
    try {
        $modelo = configuracao()['modelo_ia'] ?? null;
    } catch (Throwable) {
        return $padrao;
    }
    return is_string($modelo) && preg_match('/^[a-z0-9.\-]{3,60}$/', $modelo) ? $modelo : $padrao;
}

// Abre a ligação com o banco, com os dados do sira-config.php.
function banco(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }
    $c = configuracao();
    foreach (['host', 'banco', 'usuario', 'senha'] as $campo) {
        if (!isset($c[$campo]) || !is_string($c[$campo]) || $c[$campo] === '') {
            throw new ConfiguracaoInvalida("O sira-config.php está sem o campo '$campo'.");
        }
    }
    if (str_contains($c['banco'], 'seuusuario') || str_contains($c['usuario'], 'seuusuario')
        || str_contains($c['senha'], 'senha que') || str_contains($c['senha'], 'cole-aqui')) {
        throw new ConfiguracaoInvalida('O sira-config.php ainda tem os valores de exemplo. Troque pelo nome do banco, usuário e senha reais.');
    }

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
