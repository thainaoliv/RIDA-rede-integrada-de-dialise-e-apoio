<?php
declare(strict_types=1);

// Pergunta à IA (Gemini) e confere a resposta. Usado por aviso.php.
// Fica separado para poder ser testado sem login e sem banco (tests/php.test.js).

const RISCOS = ['agua', 'energia', 'chuva', 'estrada', 'nenhum'];
const DIAS_DA_SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
const ENDERECO_IA = 'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent';

// Confere uma leitura (ESPECIFICACAO 6). Devolve ['leitura' => leitura limpa] ou ['erro' => motivo].
// Regras: risco da lista, cidades da rede, dia da semana válido, hora de 0 a 24
// e cada trecho copiado do texto original. O que não passar é recusado.
function conferirLeitura(mixed $l, string $texto, array $cidades): array
{
    if (!is_array($l)) {
        return ['erro' => 'a resposta não é um objeto JSON'];
    }
    $risco = $l['risco'] ?? null;
    if (!in_array($risco, RISCOS, true)) {
        return ['erro' => 'risco fora da lista'];
    }
    // Aviso cancelado ou sem interrupção: não há cidade nem horário a considerar.
    if ($risco === 'nenhum') {
        $l['cidades'] = [];
        $l['inicio'] = null;
        $l['fim'] = null;
    }

    $lidas = $l['cidades'] ?? null;
    if (!is_array($lidas) || !array_is_list($lidas)) {
        return ['erro' => 'cidades não é uma lista'];
    }
    foreach ($lidas as $c) {
        if (!is_string($c) || !in_array($c, $cidades, true)) {
            return ['erro' => 'cidade fora da rede: ' . (is_string($c) ? mb_substr($c, 0, 40) : '?')];
        }
    }
    $lidas = array_values(array_unique($lidas));
    if ($risco !== 'nenhum' && $lidas === []) {
        return ['erro' => 'nenhuma cidade da rede'];
    }

    $momentos = [];
    foreach (['inicio', 'fim'] as $campo) {
        $m = $l[$campo] ?? null;
        if ($m === null) {
            if ($campo === 'inicio' && $risco !== 'nenhum') {
                return ['erro' => 'falta o início'];
            }
            $momentos[$campo] = null;
            continue;
        }
        if (!is_array($m) || !in_array($m['dia'] ?? null, DIAS_DA_SEMANA, true)) {
            return ['erro' => "dia da semana inválido em $campo"];
        }
        $hora = $m['hora'] ?? null;
        if (!is_int($hora) && !is_float($hora) || $hora < 0 || $hora > 24) {
            return ['erro' => "hora fora de 0 a 24 em $campo"];
        }
        $momentos[$campo] = ['dia' => $m['dia'], 'hora' => $hora + 0];
    }

    $trechos = $l['trechos'] ?? null;
    if (!is_array($trechos) || !array_is_list($trechos) || count($trechos) < 1 || count($trechos) > 4) {
        return ['erro' => 'são precisos de 1 a 4 trechos'];
    }
    $limpos = [];
    foreach ($trechos as $t) {
        $t = is_string($t) ? trim($t) : '';
        if ($t === '' || !str_contains($texto, $t)) {
            return ['erro' => 'trecho que não está no texto do aviso: ' . mb_substr($t, 0, 40)];
        }
        $limpos[] = $t;
    }

    return ['leitura' => [
        'risco' => $risco,
        'cidades' => $lidas,
        'inicio' => $momentos['inicio'],
        'fim' => $momentos['fim'],
        'trechos' => array_values(array_unique($limpos)),
    ]];
}

// Manda só o texto do aviso para a IA, espera no máximo $espera segundos e confere a resposta.
// Devolve ['leitura' => ...] ou ['erro' => motivo em português]. A chave vai no cabeçalho,
// nunca no endereço, e nunca aparece na mensagem de erro.
function perguntarIa(string $texto, array $pedido, array $cidades, string $chave, string $modelo,
                     int $espera = 15, string $endereco = ENDERECO_IA): array
{
    if (!function_exists('curl_init')) {
        return ['erro' => 'O servidor não tem a extensão curl do PHP para chamar a IA.'];
    }
    $corpo = [
        'systemInstruction' => ['parts' => [['text' => str_replace('{cidades}', implode(', ', $cidades), $pedido['instrucoes'])]]],
        'contents' => [['role' => 'user', 'parts' => [['text' => $texto]]]],
        'generationConfig' => [
            'temperature' => 0,
            'responseMimeType' => 'application/json',
            'responseJsonSchema' => $pedido['esquema'],
        ],
    ];
    $ch = curl_init(sprintf($endereco, rawurlencode($modelo)));
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($corpo, JSON_UNESCAPED_UNICODE),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-goog-api-key: ' . $chave],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => $espera,
    ]);
    $resposta = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $falhou = curl_errno($ch);
    curl_close($ch);

    if ($resposta === false) {
        return ['erro' => $falhou === CURLE_OPERATION_TIMEDOUT
            ? "A IA não respondeu em $espera segundos."
            : 'Não foi possível falar com a IA (sem conexão).'];
    }
    if ($status !== 200) {
        $detalhe = json_decode((string) $resposta, true)['error']['message'] ?? '';
        $chaveRecusada = str_contains($detalhe, 'API key') || in_array($status, [401, 403], true);
        return ['erro' => match (true) {
            $chaveRecusada => 'A chave da IA foi recusada. Confira o campo chave_ia do sira-config.php.',
            $status === 429 => 'A IA atingiu o limite de uso. Tente mais tarde.',
            $status === 503 => 'A IA está sobrecarregada agora. Tente de novo em alguns minutos.',
            $status === 404 => "O modelo $modelo não foi encontrado na IA.",
            default => "A IA respondeu com erro $status.",
        }];
    }

    // O texto da resposta vem em candidates[0].content.parts (pulando partes de "pensamento").
    $dados = json_decode((string) $resposta, true);
    $partes = $dados['candidates'][0]['content']['parts'] ?? [];
    $json = '';
    foreach ($partes as $p) {
        if (empty($p['thought']) && isset($p['text'])) {
            $json .= $p['text'];
        }
    }
    $conferida = conferirLeitura(json_decode($json, true), $texto, $cidades);
    if (isset($conferida['erro'])) {
        return ['erro' => 'A leitura da IA foi recusada na conferência: ' . $conferida['erro'] . '.'];
    }
    return $conferida;
}
