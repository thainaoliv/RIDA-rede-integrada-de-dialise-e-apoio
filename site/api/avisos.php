<?php
declare(strict_types=1);

// Avisos que chegaram nesta simulação (ESPECIFICACAO 4.4). Só a coordenação.
// GET                                  → { avisos, restantes }
// POST { acao: "receber" }             → traz o próximo aviso de avisos.json
// POST { acao: "descartar", aviso: id } → arquiva o aviso
// avisos: [{ id, origem, texto, recebido_em }], do mais novo para o mais antigo, sem os descartados.
// O gabarito de avisos.json nunca sai daqui: ele só serve para a medição da IA.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';
require __DIR__ . '/simulacao.php';

exigirConta('coordenacao');
$metodo = $_SERVER['REQUEST_METHOD'];
if ($metodo !== 'GET' && $metodo !== 'POST') {
    responder(['erro' => 'Método não permitido.'], 405);
}

$todos = [];
foreach (json_decode((string) file_get_contents(__DIR__ . '/../dados/avisos.json'), true) as $a) {
    $todos[$a['id']] = $a;
}

try {
    $db = banco();
    $sim = simulacao($db);
    $recebidos = function () use ($db, $sim): array {
        $c = $db->prepare('SELECT aviso, situacao, UNIX_TIMESTAMP(recebido_em) AS recebido_em
                           FROM avisos_recebidos WHERE simulacao = ? ORDER BY recebido_em DESC, aviso DESC');
        $c->execute([$sim]);
        return $c->fetchAll();
    };

    if ($metodo === 'POST') {
        $corpo = lerJson();
        $acao = $corpo['acao'] ?? null;
        if ($acao === 'receber') {
            $ja = array_column($recebidos(), 'aviso');
            $proximo = null;
            foreach ($todos as $id => $a) { // na ordem de avisos.json
                if (!in_array($id, $ja, true)) {
                    $proximo = $id;
                    break;
                }
            }
            if ($proximo === null) {
                responder(['erro' => 'Todos os ' . count($todos) . ' avisos já chegaram nesta simulação.'], 409);
            }
            $db->prepare('INSERT IGNORE INTO avisos_recebidos (simulacao, aviso) VALUES (?, ?)')->execute([$sim, $proximo]);
        } elseif ($acao === 'descartar') {
            $id = $corpo['aviso'] ?? null;
            if (!is_string($id) || !isset($todos[$id])) {
                responder(['erro' => 'Aviso desconhecido.'], 404);
            }
            $m = $db->prepare("UPDATE avisos_recebidos SET situacao = 'descartado' WHERE simulacao = ? AND aviso = ?");
            $m->execute([$sim, $id]);
            if ($m->rowCount() === 0 && !in_array($id, array_column($recebidos(), 'aviso'), true)) {
                responder(['erro' => 'Este aviso ainda não chegou.'], 404);
            }
        } else {
            responder(['erro' => 'Ação desconhecida.'], 400);
        }
    }

    $lista = $recebidos();
    $avisos = [];
    foreach ($lista as $r) {
        if ($r['situacao'] === 'novo' && isset($todos[$r['aviso']])) {
            $a = $todos[$r['aviso']];
            $avisos[] = ['id' => $a['id'], 'origem' => $a['origem'], 'texto' => $a['texto'], 'recebido_em' => (int) $r['recebido_em']];
        }
    }
    responder(['avisos' => $avisos, 'restantes' => count($todos) - count($lista), 'novo' => $proximo ?? null]);
} catch (Throwable $e) {
    falhaDoBanco($e);
}
