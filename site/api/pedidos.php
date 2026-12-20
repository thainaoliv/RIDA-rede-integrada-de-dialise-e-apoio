<?php
declare(strict_types=1);

// Pedidos de ajuda (ESPECIFICACAO 4.3 e 4.6).
// POST {codigo, motivo}: o paciente, pelo link da página dele, pede para falar com a equipe.
// Sem login: o código sorteado do link é a autorização, e só vale para o plano em vigor.
// Listar e marcar "Atendido" (coordenação) entram na parte 4.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';

const MOTIVOS_PACIENTE = ['transporte', 'horario', 'distancia', 'outro']; // iguais a site/js/conversa.js

exigirMetodo('POST');
$d = lerJson();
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
    $aberto = $db->prepare("SELECT motivo FROM pedidos WHERE sessao = ? AND situacao = 'aguardando' LIMIT 1");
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
