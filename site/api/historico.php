<?php
declare(strict_types=1);

// Paradas informadas pelas clínicas nesta simulação, da mais recente para a mais antiga.
// Só a coordenação. A Rede mostra as que ainda não acabaram, com "Preparar plano".
// (Na parte 6 este arquivo também lista os planos aprovados, para o histórico.)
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
    $consulta->execute([simulacao($db)]);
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
} catch (Throwable $e) {
    falhaDoBanco($e);
}
responder(['informadas' => $informadas]);
