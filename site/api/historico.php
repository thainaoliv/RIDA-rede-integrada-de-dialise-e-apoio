<?php
declare(strict_types=1);

// Histórico de paradas desta simulação (ESPECIFICACAO 4.5), do mais recente para o mais antigo.
// Só a coordenação. Devolve:
//   planos:     os planos aprovados, com o motivo, as datas e os números da aprovação;
//   informadas: as paradas informadas pelas clínicas (a Rede mostra as que ainda não acabaram).
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';
require __DIR__ . '/simulacao.php';

exigirMetodo('GET');
exigirConta('coordenacao');

try {
    $db = banco();
    $consulta = $db->prepare(
        'SELECT i.id, i.clinica, c.nome, c.cidade, i.inicio, i.fim, i.duracao, i.motivo, i.motivo_texto,
                UNIX_TIMESTAMP(i.informada_em) AS informada_em
         FROM paradas_informadas i JOIN clinicas c ON c.id = i.clinica
         WHERE i.simulacao = ?
         ORDER BY i.id DESC
         LIMIT 100'
    );
    $sim = simulacao($db);
    $consulta->execute([$sim]);
    $informadas = [];
    foreach ($consulta as $l) {
        $informadas[] = [
            'id' => (int) $l['id'],
            'clinica' => $l['clinica'],
            'nome' => $l['nome'],
            'cidade' => $l['cidade'],
            'de' => $l['inicio'],
            'ate' => $l['fim'],
            'duracao' => (int) $l['duracao'],
            'motivo' => $l['motivo'],
            'motivo_texto' => $l['motivo_texto'],
            'informada_em' => (int) $l['informada_em'],
        ];
    }

    $consulta = $db->prepare(
        'SELECT id, paradas, inicio, fim, duracao, motivo, motivo_texto, afetados, atrasados,
                UNIX_TIMESTAMP(aprovado_em) AS aprovado_em
         FROM planos WHERE simulacao = ?
         ORDER BY id DESC
         LIMIT 100'
    );
    $consulta->execute([$sim]);
    $planos = [];
    foreach ($consulta as $l) {
        $planos[] = [
            'id' => (int) $l['id'],
            'paradas' => explode(',', $l['paradas']),
            'de' => $l['inicio'],   // null nos planos de antes do calendário
            'ate' => $l['fim'],
            'duracao' => (int) $l['duracao'],
            'motivo' => $l['motivo'],
            'motivo_texto' => $l['motivo_texto'],
            'afetados' => (int) $l['afetados'],
            'atrasados' => (int) $l['atrasados'],
            'aprovado_em' => (int) $l['aprovado_em'],
        ];
    }
} catch (Throwable $e) {
    falhaDoBanco($e);
}
responder(['planos' => $planos, 'informadas' => $informadas]);
