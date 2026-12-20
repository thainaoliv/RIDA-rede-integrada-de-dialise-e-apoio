<?php
declare(strict_types=1);

// Confere usuário e senha e abre a sessão.
// Depois de 5 erros seguidos no mesmo usuário, espera de 1 minuto.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';

exigirMetodo('POST');

const ERRO = 'Usuário ou senha incorretos.';
const MAX_ERROS = 5;
const ESPERA = 60; // segundos

// Confere a entrada antes de tudo.
$dados = lerJson();
$usuario = $dados['usuario'] ?? null;
$senha = $dados['senha'] ?? null;
if (!is_string($usuario) || !is_string($senha)
    || !preg_match('/^[a-z]{2,30}$/', $usuario)
    || $senha === '' || strlen($senha) > 200) {
    responder(['erro' => ERRO], 401);
}

try {
    $db = banco();

    // 1. Está esperando por erros demais?
    $consulta = $db->prepare(
        'SELECT erros, TIMESTAMPDIFF(SECOND, ultima, NOW()) AS passou FROM tentativas WHERE usuario = ?'
    );
    $consulta->execute([$usuario]);
    $t = $consulta->fetch();
    if ($t && (int) $t['erros'] >= MAX_ERROS && (int) $t['passou'] < ESPERA) {
        responder(['erro' => 'Muitas tentativas. Espere 1 minuto e tente de novo.'], 429);
    }

    // 2. Busca a conta e confere a senha pelo hash.
    $consulta = $db->prepare(
        'SELECT c.usuario, c.perfil, c.clinica, c.senha_hash, k.nome, k.cidade
         FROM contas c LEFT JOIN clinicas k ON k.id = c.clinica
         WHERE c.usuario = ?'
    );
    $consulta->execute([$usuario]);
    $conta = $consulta->fetch();

    // Mesmo sem conta, confere contra um hash qualquer: assim a resposta
    // leva o mesmo tempo e não revela quais usuários existem.
    $hash = $conta['senha_hash'] ?? '$2y$10$mUdzpjRyspqIXmjZLAHwpeb6qvjRcDvKEGUoJvahHOHwacTafONGK';
    $certa = password_verify($senha, $hash) && $conta !== false;

    if (!$certa) {
        // Conta o erro. Se a espera já passou, recomeça a contagem.
        $db->prepare(
            'INSERT INTO tentativas (usuario, erros, ultima) VALUES (?, 1, NOW())
             ON DUPLICATE KEY UPDATE
               erros = IF(erros >= ? AND TIMESTAMPDIFF(SECOND, ultima, NOW()) >= ?, 1, erros + 1),
               ultima = NOW()'
        )->execute([$usuario, MAX_ERROS, ESPERA]);
        responder(['erro' => ERRO], 401);
    }

    $db->prepare('DELETE FROM tentativas WHERE usuario = ?')->execute([$usuario]);
} catch (Throwable $e) {
    // Banco fora do ar ou sem sira-config.php. A tela oferece o modo sem banco
    // e mostra o motivo, para ajudar a corrigir. Nunca mostra senha nem a mensagem do banco.
    falhaDoBanco($e);
}

// 3. Senha certa: código de sessão novo, para ninguém reaproveitar um antigo.
iniciarSessao();
session_regenerate_id(true);
$_SESSION['conta'] = [
    'usuario' => $conta['usuario'],
    'perfil' => $conta['perfil'],
    'clinica' => $conta['clinica'],
    'nome' => $conta['perfil'] === 'coordenacao'
        ? 'Coordenação regional'
        : "Clínica {$conta['nome']}, {$conta['cidade']}",
];
responder($_SESSION['conta']);
