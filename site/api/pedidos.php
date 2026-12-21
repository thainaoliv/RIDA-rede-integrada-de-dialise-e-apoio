<?php
declare(strict_types=1);

// Pedidos de ajuda (ESPECIFICACAO 4.3 e 4.6).
// POST {codigo, motivo}    o paciente, pela página dele, pede para falar com a equipe.
//                          Sem login: o código sorteado do link é a autorização, e só vale
//                          para o plano em vigor.
// GET                      a coordenação lista os pedidos da simulação dela.
// POST {atender: id}       a coordenação marca um pedido como atendido.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';
require __DIR__ . '/simulacao.php';
require __DIR__ . '/dados.php';

const MOTIVOS_PACIENTE = ['transporte', 'horario', 'distancia', 'outro']; // iguais a site/js/conversa.js

// ---------- Coordenação: lista ----------
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    exigirConta('coordenacao');
    try {
        $db = banco();
        $sim = simulacao($db);
        $consulta = $db->prepare(
            "SELECT pe.id, pe.origem, pe.motivo, pe.situacao, UNIX_TIMESTAMP(pe.criado_em) AS criado_em,
                    s.paciente, s.clinica, s.hora, p.id AS plano, p.base,
                    (SELECT MAX(id) FROM planos WHERE simulacao = ?) AS ultimo
             FROM pedidos pe
             JOIN sessoes_novas s ON s.codigo = pe.sessao
             JOIN planos p ON p.id = s.plano
             WHERE p.simulacao = ?
             ORDER BY pe.situacao = 'atendido', pe.criado_em DESC, pe.id DESC
             LIMIT 200"
        );
        $consulta->execute([$sim, $sim]);
        $rel = relogio();
        $pedidos = [];
        foreach ($consulta as $l) {
            $desvio = $l['base'] === null ? 0 : horaDoDia($rel, $l['base']); // horas na base de hoje
            $pedidos[] = [
                'id' => (int) $l['id'],
                'origem' => $l['origem'],
                'motivo' => $l['motivo'],
                'situacao' => $l['situacao'],
                'criado_em' => (int) $l['criado_em'],
                'paciente' => $l['paciente'],
                'clinica' => $l['clinica'],
                'hora' => $l['hora'] === null ? null : (int) $l['hora'] + $desvio,
                'antigo' => (int) $l['plano'] !== (int) $l['ultimo'], // de um plano que já foi substituído
            ];
        }
    } catch (Throwable $e) {
        falhaDoBanco($e);
    }
    responder(['pedidos' => $pedidos]);
}

exigirMetodo('POST');
$d = lerJson();

// ---------- Coordenação: marcar como atendido ----------
if (array_key_exists('atender', $d)) {
    exigirConta('coordenacao');
    $id = $d['atender'];
    if (!is_int($id) || $id < 1) {
        responder(['erro' => 'Pedido inválido.'], 400);
    }
    try {
        $db = banco();
        $sim = simulacao($db);
        // Só pedidos da simulação desta coordenação.
        $db->prepare(
            "UPDATE pedidos pe
             JOIN sessoes_novas s ON s.codigo = pe.sessao
             JOIN planos p ON p.id = s.plano
             SET pe.situacao = 'atendido'
             WHERE pe.id = ? AND p.simulacao = ?"
        )->execute([$id, $sim]);
        $existe = $db->prepare(
            'SELECT pe.situacao FROM pedidos pe
             JOIN sessoes_novas s ON s.codigo = pe.sessao
             JOIN planos p ON p.id = s.plano
             WHERE pe.id = ? AND p.simulacao = ?'
        );
        $existe->execute([$id, $sim]);
        if ($existe->fetchColumn() === false) {
            responder(['erro' => 'Pedido não encontrado.'], 404);
        }
    } catch (Throwable $e) {
        falhaDoBanco($e);
    }
    responder(['id' => $id, 'situacao' => 'atendido']);
}

// ---------- Paciente: pedir ajuda pelo link ----------
$codigo = $d['codigo'] ?? null;
if (!is_string($codigo) || !preg_match('/^[0-9a-f]{32}$/', $codigo)) {
    responder(['erro' => 'Link inválido ou vencido.'], 404);
}
$motivo = $d['motivo'] ?? null;
if (!is_string($motivo) || !in_array($motivo, MOTIVOS_PACIENTE, true)) {
    responder(['erro' => 'Escolha o motivo.'], 400);
}

try {
    $db = banco();
    $consulta = $db->prepare(
        'SELECT p.id AS plano, (SELECT MAX(id) FROM planos WHERE simulacao = p.simulacao) AS ultimo
         FROM sessoes_novas s JOIN planos p ON p.id = s.plano
         WHERE s.codigo = ?'
    );
    $consulta->execute([$codigo]);
    $s = $consulta->fetch();
    if (!$s) {
        responder(['erro' => 'Link inválido ou vencido.'], 404);
    }
    if ((int) $s['plano'] !== (int) $s['ultimo']) {
        responder(['erro' => 'Este link é de um plano que foi substituído. Espere a nova mensagem.'], 409);
    }

    // Um pedido aberto por paciente: se já há um esperando, não cria outro.
    $aberto = $db->prepare("SELECT motivo FROM pedidos WHERE sessao = ? AND origem = 'paciente' AND situacao = 'aguardando' LIMIT 1");
    $aberto->execute([$codigo]);
    $jaFeito = $aberto->fetchColumn();
    if ($jaFeito !== false) {
        responder(['novo' => false, 'motivo' => $jaFeito]);
    }

    $db->prepare("INSERT INTO pedidos (sessao, origem, motivo) VALUES (?, 'paciente', ?)")->execute([$codigo, $motivo]);
} catch (Throwable $e) {
    falhaDoBanco($e);
}
responder(['novo' => true, 'motivo' => $motivo]);
