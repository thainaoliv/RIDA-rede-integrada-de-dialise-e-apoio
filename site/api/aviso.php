<?php
declare(strict_types=1);

// Leitura de um aviso pela IA (ESPECIFICACAO 6). Só a coordenação.
// GET ?id=a01 → { id, fonte: "ia" | "gravada", modelo, leitura, motivo }
//   leitura: { risco, cidades, inicio, fim, trechos }, já conferida pelo servidor.
//   fonte "gravada": a IA não pôde ser usada agora (motivo diz por quê) e vale o plano B,
//   site/dados/leituras-gravadas.json, criado a partir de leituras reais (python/medir_ia.py --ler).
// Só o texto do aviso vai para a IA. Cada aviso é lido uma vez: a leitura fica na tabela leituras.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';
require __DIR__ . '/leitura.php';

exigirMetodo('GET');
exigirConta('coordenacao');

const ESPERA_IA = 15; // segundos

$avisos = json_decode((string) file_get_contents(__DIR__ . '/../dados/avisos.json'), true);
$id = $_GET['id'] ?? null;
$aviso = null;
foreach ($avisos as $a) {
    if ($a['id'] === $id) {
        $aviso = $a;
    }
}
if ($aviso === null) {
    responder(['erro' => 'Aviso desconhecido.'], 404); // só ids de avisos.json
}

$pedido = json_decode((string) file_get_contents(__DIR__ . '/../dados/pedido-ia.json'), true);
$modelo = modeloDaIa($pedido['modelo']);

try {
    $db = banco();
    $cidades = $db->query('SELECT DISTINCT cidade FROM clinicas ORDER BY cidade')->fetchAll(PDO::FETCH_COLUMN);

    // 1. Já lida antes: devolve a mesma leitura, sem chamar a IA de novo.
    $guardada = $db->prepare('SELECT modelo, resposta FROM leituras WHERE aviso = ?');
    $guardada->execute([$id]);
    $linha = $guardada->fetch();
    if ($linha) {
        responder(['id' => $id, 'fonte' => 'ia', 'modelo' => $linha['modelo'], 'leitura' => json_decode($linha['resposta'], true), 'motivo' => null]);
    }

    // 2. Pergunta à IA e confere a resposta.
    $chave = chaveDaIa();
    if ($chave === null) {
        $motivo = 'A IA está desligada: não há chave no sira-config.php.';
    } else {
        $r = perguntarIa($aviso['texto'], $pedido, $cidades, $chave, $modelo);
        if (isset($r['leitura'])) {
            $db->prepare('INSERT IGNORE INTO leituras (aviso, modelo, resposta) VALUES (?, ?, ?)')
                ->execute([$id, $modelo, json_encode($r['leitura'], JSON_UNESCAPED_UNICODE)]);
            responder(['id' => $id, 'fonte' => 'ia', 'modelo' => $modelo, 'leitura' => $r['leitura'], 'motivo' => null]);
        }
        $motivo = $r['erro'];
    }
} catch (Throwable $e) {
    falhaDoBanco($e);
}

// 3. Plano B: a leitura gravada.
$arquivo = __DIR__ . '/../dados/leituras-gravadas.json';
$gravadas = is_file($arquivo) ? json_decode((string) file_get_contents($arquivo), true) : null;
// A leitura gravada passa pela mesma conferência que a da IA.
$gravada = conferirLeitura($gravadas['leituras'][$id] ?? null, $aviso['texto'], $cidades);
if (isset($gravada['leitura'])) {
    responder(['id' => $id, 'fonte' => 'gravada', 'modelo' => $gravadas['modelo'] ?? null, 'leitura' => $gravada['leitura'], 'motivo' => $motivo]);
}
responder(['erro' => "Leitura indisponível. $motivo E não há leitura gravada que passe na conferência para este aviso."], 503);
