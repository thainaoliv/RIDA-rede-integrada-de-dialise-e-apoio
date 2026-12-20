<?php
declare(strict_types=1);

// Devolve clínicas, pacientes e vagas do banco, no formato de site/dados/rede.json.
// Só a coordenação vê a rede inteira.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';
require __DIR__ . '/simulacao.php';
require __DIR__ . '/dados.php';

exigirMetodo('GET');
exigirConta('coordenacao');

try {
    $db = banco();
    responder(carregarRede($db, simulacao($db)));
} catch (Throwable $e) {
    falhaDoBanco($e);
}
