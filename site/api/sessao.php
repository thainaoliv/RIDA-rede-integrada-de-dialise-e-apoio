<?php
declare(strict_types=1);

// Página do paciente (ESPECIFICACAO 4.6). Sem login: quem tem o link vê só a própria sessão.
// GET ?codigo=...           a sessão do paciente
// POST {codigo, resposta}    salva "vou" ou "preciso_de_ajuda"
// O código tem 32 letras e números sorteados; nunca é o número do paciente.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';
require __DIR__ . '/dados.php';

const RESPOSTAS = ['vou', 'preciso_de_ajuda'];

function lerCodigo(mixed $codigo): string
{
    if (!is_string($codigo) || !preg_match('/^[0-9a-f]{32}$/', $codigo)) {
        responder(['erro' => 'Link inválido ou vencido.'], 404);
    }
    return $codigo;
}

// Confere a entrada antes de abrir o banco.
$metodo = $_SERVER['REQUEST_METHOD'];
if ($metodo === 'POST') {
    $d = lerJson();
    $codigo = lerCodigo($d['codigo'] ?? null);
    $resposta = $d['resposta'] ?? null;
    if (!is_string($resposta) || !in_array($resposta, RESPOSTAS, true)) {
        responder(['erro' => 'Resposta inválida.'], 400);
    }
} else {
    exigirMetodo('GET');
    $codigo = lerCodigo($_GET['codigo'] ?? null);
}

try {
    $db = banco();
    $consulta = $db->prepare(
        'SELECT s.paciente, s.clinica, s.hora, s.resposta, p.id AS plano, p.motivo, p.motivo_texto, p.agora, p.base, p.inicio, p.fim, p.transporte AS incluidos,
                (SELECT MAX(id) FROM planos WHERE simulacao = p.simulacao) AS ultimo
         FROM sessoes_novas s JOIN planos p ON p.id = s.plano
         WHERE s.codigo = ?'
    );
    $consulta->execute([$codigo]);
    $s = $consulta->fetch();
    if (!$s) {
        responder(['erro' => 'Link inválido ou vencido.'], 404);
    }

    // Se a coordenação aprovou um plano novo, este link deixa de valer.
    $antigo = (int) $s['plano'] !== (int) $s['ultimo'];
    if ($metodo === 'POST') {
        if ($antigo) {
            responder(['erro' => 'Este link é de um plano que foi substituído. Espere a nova mensagem.'], 409);
        }
        $db->prepare('UPDATE sessoes_novas SET resposta = ? WHERE codigo = ?')->execute([$resposta, $codigo]);
        $s['resposta'] = $resposta;
    }

    $paciente = $db->prepare('SELECT id, clinica, grupo, turno, x, y, faltou, transporte FROM pacientes WHERE id = ?');
    $paciente->execute([$s['paciente']]);
    $p = $paciente->fetch();

    $clinica = $db->prepare('SELECT id, nome, cidade, x, y FROM clinicas WHERE id = ?');
    $buscarClinica = static function (?string $id) use ($clinica): ?array {
        if ($id === null) {
            return null;
        }
        $clinica->execute([$id]);
        $c = $clinica->fetch();
        return ['id' => $c['id'], 'nome' => $c['nome'], 'cidade' => $c['cidade'], 'x' => (float) $c['x'], 'y' => (float) $c['y']];
    };
    $origem = $buscarClinica($p['clinica']);
    $destino = $buscarClinica($s['clinica']);
} catch (Throwable $e) {
    falhaDoBanco($e);
}

// As horas do plano contam da base do dia da aprovação; passam para a base de hoje.
$rel = relogio();
$desvio = $s['base'] === null ? 0 : horaDoDia($rel, $s['base']);

responder([
    'antigo' => $antigo,
    'resposta' => $s['resposta'],
    'base' => $rel['base'],
    'motivo' => $s['motivo'],             // por que a clínica parou
    'motivo_texto' => $s['motivo_texto'],
    'de' => $s['inicio'],
    'ate' => $s['fim'],
    'inicio' => (int) $s['agora'] + $desvio,   // quando a parada começou a contar
    'paciente' => [
        'id' => $p['id'],
        'grupo' => (int) $p['grupo'],
        'turno' => (int) $p['turno'],
        'x' => (float) $p['x'],
        'y' => (float) $p['y'],
        'faltou' => (bool) $p['faltou'],
        // Precisa de transporte pelo cadastro ou porque a coordenação incluiu no plano.
        'transporte' => (bool) $p['transporte'] || in_array($p['id'], listaDeTransporte($s['incluidos']), true),
    ],
    'origem' => $origem,
    'destino' => $destino,
    'hora' => $s['hora'] === null ? null : (int) $s['hora'] + $desvio,
]);
