<?php
declare(strict_types=1);

// Minha unidade (ESPECIFICACAO 4.8): só contas de clínica, e só a própria clínica.
// A clínica vem da sessão de login, nunca do que o navegador envia.
// GET                                      a clínica, quem vai chegar pelo último plano aprovado,
//                                          as vagas e as paradas informadas.
// POST {acao: "vagas", livres}             muda as vagas que a clínica oferece.
// POST {acao: "parada", de, ate, motivo, motivo_texto}   informa uma parada à coordenação.
// POST {acao: "nao_veio", paciente}        o paciente não veio: pedido para a coordenação.
// POST {acao: "troca", paciente, motivo}   pede para a coordenação trocar a vaga.
// Todo POST devolve os dados da tela de novo, já atualizados.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';
require __DIR__ . '/simulacao.php';
require __DIR__ . '/dados.php';

const MOTIVOS_TROCA = ['vaga_nao_serve', 'transporte', 'horario', 'outro'];

$conta = exigirConta('unidade');
$clinica = (string) $conta['clinica'];

// Grupo (0: seg/qua/sex, 1: ter/qui/sáb) e turno (0, 1, 2) de uma hora do plano; null fora dos turnos.
function grupoETurno(int $hora): ?array
{
    $t = array_search($hora % 24, TURNOS, true);
    $dia = intdiv($hora, 24) % 7;
    if ($t === false || $dia === 6) {
        return null;
    }
    return [in_array($dia, GRUPOS[0], true) ? 0 : 1, $t];
}

// Tudo o que a tela mostra.
function dadosDaUnidade(PDO $db, string $sim, string $cid): array
{
    $rel = relogio();
    $rede = carregarRede($db, $sim);
    $porClinica = array_column($rede['clinicas'], null, 'id');
    $porPaciente = array_column($rede['pacientes'], null, 'id');
    $c = $porClinica[$cid];

    // Máximo: máquinas menos os pacientes da própria clínica naquele turno.
    $daCasa = [[0, 0, 0], [0, 0, 0]];
    foreach ($rede['pacientes'] as $p) {
        if ($p['clinica'] === $cid) {
            $daCasa[$p['grupo']][$p['turno']]++;
        }
    }
    $maximo = array_map(fn ($l) => array_map(fn ($n) => max(0, $c['maquinas'] - $n), $l), $daCasa);

    // Quem vai chegar, pelo último plano aprovado. Mínimo de vagas: as que esse plano ainda vai usar.
    $minimo = [[0, 0, 0], [0, 0, 0]];
    $reservas = [[[], [], []], [[], [], []]]; // por turno: os pacientes da parada que ainda vão usar a vaga
    $chegadas = [];
    $parada = null;
    $plano = ultimoPlano($db, $sim);
    if ($plano !== null) {
        $usadas = [];
        foreach ($plano['sessoes'] as $pid => $s) {
            if ($s['clinica'] !== $cid) {
                continue;
            }
            $pid = (string) $pid;
            $p = $porPaciente[$pid];
            $origem = $porClinica[$p['clinica']];
            if ($s['hora'] > $rel['hora']) {
                $usadas[$s['hora']] = ($usadas[$s['hora']] ?? 0) + 1;
                $gt = grupoETurno($s['hora']);
                if ($gt !== null) {
                    $reservas[$gt[0]][$gt[1]][] = ['paciente' => $pid, 'hora' => $s['hora']];
                }
            }
            $chegadas[$pid] = [
                'paciente' => $pid,
                'hora' => $s['hora'],
                'origem' => ['nome' => $origem['nome'], 'cidade' => $origem['cidade']],
                'transporte' => $p['transporte'] || in_array($pid, $plano['transporte'], true),
                'prioridade' => $p['prioridade'],
                'pedido' => null,
            ];
        }
        foreach ($usadas as $hora => $n) {
            $gt = grupoETurno($hora);
            if ($gt !== null) {
                $minimo[$gt[0]][$gt[1]] = max($minimo[$gt[0]][$gt[1]], $n);
            }
        }

        // O último pedido desta clínica para cada paciente que vai chegar.
        $pedidos = $db->prepare(
            "SELECT s.paciente, pe.motivo, pe.situacao FROM pedidos pe
             JOIN sessoes_novas s ON s.codigo = pe.sessao
             WHERE s.plano = ? AND s.clinica = ? AND pe.origem = 'clinica'
             ORDER BY pe.id"
        );
        $pedidos->execute([$plano['id'], $cid]);
        foreach ($pedidos as $pe) {
            if (isset($chegadas[$pe['paciente']])) {
                $chegadas[$pe['paciente']]['pedido'] = ['motivo' => $pe['motivo'], 'situacao' => $pe['situacao']];
            }
        }

        // Esta clínica está parada no plano aprovado, e a parada ainda não acabou?
        if (in_array($cid, $plano['paradas'], true) && $plano['ate'] !== null && $plano['ate'] >= $rel['hoje']) {
            $parada = ['de' => $plano['de'], 'ate' => $plano['ate'], 'motivo' => $plano['motivo'], 'motivo_texto' => $plano['motivo_texto']];
        }
    }
    $chegadas = array_values($chegadas);
    usort($chegadas, fn ($a, $b) => [$a['hora'], $a['paciente']] <=> [$b['hora'], $b['paciente']]);

    $informadas = $db->prepare(
        'SELECT inicio, fim, motivo, motivo_texto, UNIX_TIMESTAMP(informada_em) AS informada_em
         FROM paradas_informadas WHERE simulacao = ? AND clinica = ? ORDER BY id DESC LIMIT 5'
    );
    $informadas->execute([$sim, $cid]);
    $paradas = [];
    foreach ($informadas as $l) {
        $paradas[] = [
            'de' => $l['inicio'],
            'ate' => $l['fim'],
            'motivo' => $l['motivo'],
            'motivo_texto' => $l['motivo_texto'],
            'informada_em' => (int) $l['informada_em'],
        ];
    }

    return [
        'clinica' => ['id' => $c['id'], 'nome' => $c['nome'], 'cidade' => $c['cidade'], 'maquinas' => $c['maquinas']],
        'plano' => $plano === null ? null : ['aprovado_em' => $plano['aprovado_em'], 'chegadas' => $chegadas],
        'parada' => $parada,
        'vagas' => ['livres' => $rede['livres'][$cid], 'minimo' => $minimo, 'maximo' => $maximo, 'pacientes' => $daCasa, 'reservas' => $reservas],
        'paradas_informadas' => $paradas,
    ];
}

function recusar(string $motivo, int $codigo = 400): never
{
    responder(['erro' => $motivo], $codigo);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $db = banco();
        $dados = dadosDaUnidade($db, simulacao($db), $clinica);
    } catch (Throwable $e) {
        falhaDoBanco($e);
    }
    responder($dados);
}

exigirMetodo('POST');
$d = lerJson();
$acao = $d['acao'] ?? null;

try {
    $db = banco();
    $sim = simulacao($db);
    $atual = dadosDaUnidade($db, $sim, $clinica);
} catch (Throwable $e) {
    falhaDoBanco($e);
}

// ---------- Vagas ----------
if ($acao === 'vagas') {
    $livres = $d['livres'] ?? null;
    $ok = is_array($livres) && array_is_list($livres) && count($livres) === 2;
    for ($g = 0; $ok && $g < 2; $g++) {
        $ok = is_array($livres[$g]) && array_is_list($livres[$g]) && count($livres[$g]) === 3;
        for ($t = 0; $ok && $t < 3; $t++) {
            $ok = is_int($livres[$g][$t]);
        }
    }
    if (!$ok) {
        recusar('Vagas inválidas.');
    }
    foreach ([0, 1] as $g) {
        foreach ([0, 1, 2] as $t) {
            $n = $livres[$g][$t];
            $min = $atual['vagas']['minimo'][$g][$t];
            $max = $atual['vagas']['maximo'][$g][$t];
            $turno = (['seg, qua e sex', 'ter, qui e sáb'][$g]) . ' às ' . TURNOS[$t] . 'h';
            if ($n < $min) {
                $quem = implode(', ', array_unique(array_column($atual['vagas']['reservas'][$g][$t], 'paciente')));
                recusar("Em $turno, a interrupção já reservou $min " . ($min === 1 ? 'lugar' : 'lugares') . " (paciente $quem). Para oferecer menos, peça a troca à coordenação.");
            }
            if ($n > $max) {
                recusar("Em $turno, o máximo é $max: as outras máquinas atendem os pacientes da própria clínica.");
            }
        }
    }
    try {
        $salvar = $db->prepare(
            'INSERT INTO vagas_alteradas (simulacao, clinica, grupo, turno, quantidade) VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE quantidade = VALUES(quantidade)'
        );
        foreach ([0, 1] as $g) {
            foreach ([0, 1, 2] as $t) {
                $salvar->execute([$sim, $clinica, $g, $t, $livres[$g][$t]]);
            }
        }
        responder(dadosDaUnidade($db, $sim, $clinica));
    } catch (Throwable $e) {
        falhaDoBanco($e);
    }
}

// ---------- Informar parada ----------
if ($acao === 'parada') {
    $rel = relogio();
    $de = $d['de'] ?? null;
    $ate = $d['ate'] ?? null;
    $erroDatas = erroNasDatas($de, $ate, $rel);
    if ($erroDatas !== null) {
        recusar($erroDatas);
    }
    $motivo = $d['motivo'] ?? null;
    if (!is_string($motivo) || !array_key_exists($motivo, MOTIVOS_PARADA)) {
        recusar('Escolha o motivo da interrupção.');
    }
    $motivoTexto = null;
    if ($motivo === 'outro') {
        $motivoTexto = textoDoMotivo($d['motivo_texto'] ?? null);
        if ($motivoTexto === null) {
            recusar('Escreva o motivo da interrupção (de 3 a 120 letras).');
        }
    }
    ['duracao' => $duracao] = periodo($de, $ate, $rel);
    try {
        $db->prepare(
            'INSERT INTO paradas_informadas (simulacao, clinica, duracao, inicio, fim, motivo, motivo_texto) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([$sim, $clinica, $duracao, $de, $ate, $motivo, $motivoTexto]);
        responder(dadosDaUnidade($db, $sim, $clinica));
    } catch (Throwable $e) {
        falhaDoBanco($e);
    }
}

// ---------- "Não veio" e "Pedir troca" ----------
if ($acao === 'nao_veio' || $acao === 'troca') {
    $pid = $d['paciente'] ?? null;
    $chegada = null;
    foreach ($atual['plano']['chegadas'] ?? [] as $ch) {
        if ($ch['paciente'] === $pid) {
            $chegada = $ch;
        }
    }
    // Só para paciente que vai chegar nesta clínica pelo plano aprovado.
    if ($chegada === null) {
        recusar('Este paciente não vai chegar na sua clínica pelo plano aprovado.', 404);
    }
    if ($acao === 'nao_veio') {
        $motivo = 'nao_veio';
        if ($chegada['hora'] > relogio()['hora']) {
            recusar('"Não veio" só pode ser marcado depois do horário da sessão.');
        }
    } else {
        $motivo = $d['motivo'] ?? null;
        if (!is_string($motivo) || !in_array($motivo, MOTIVOS_TROCA, true)) {
            recusar('Escolha o motivo do pedido de troca.');
        }
    }
    if (($chegada['pedido']['situacao'] ?? null) === 'aguardando') {
        recusar('Já há um pedido da clínica para este paciente esperando a coordenação.', 409);
    }
    try {
        $sessao = $db->prepare(
            'SELECT s.codigo FROM sessoes_novas s
             WHERE s.plano = (SELECT MAX(id) FROM planos WHERE simulacao = ?) AND s.paciente = ? AND s.clinica = ?'
        );
        $sessao->execute([$sim, $pid, $clinica]);
        $codigo = $sessao->fetchColumn();
        if ($codigo === false) {
            recusar('Este paciente não vai chegar na sua clínica pelo plano aprovado.', 404);
        }
        $db->prepare("INSERT INTO pedidos (sessao, origem, motivo) VALUES (?, 'clinica', ?)")->execute([$codigo, $motivo]);
        responder(dadosDaUnidade($db, $sim, $clinica));
    } catch (Throwable $e) {
        falhaDoBanco($e);
    }
}

recusar('Ação desconhecida.');
