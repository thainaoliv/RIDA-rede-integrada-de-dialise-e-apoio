<?php
declare(strict_types=1);

// GET: o último plano aprovado nesta simulação.
// POST: aprova um plano. Só a coordenação. O servidor confere se cada vaga
// existe, se não foi usada duas vezes e se a clínica não está parada.
require __DIR__ . '/comum.php';
require __DIR__ . '/conexao.php';
require __DIR__ . '/simulacao.php';
require __DIR__ . '/dados.php';

exigirConta('coordenacao');

try {
    $db = banco();
    $sim = simulacao($db);
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        responder(['plano' => ultimoPlano($db, $sim)]);
    }
    exigirMetodo('POST');
    $rede = carregarRede($db, $sim);
} catch (Throwable $e) {
    falhaDoBanco($e);
}

function recusar(string $motivo): never
{
    responder(['erro' => $motivo], 400);
}

// ---------- Confere a entrada ----------
$d = lerJson();
$ids = array_column($rede['clinicas'], 'id');

$paradas = $d['paradas'] ?? null;
if (!is_array($paradas) || !array_is_list($paradas) || $paradas === []
    || count($paradas) !== count(array_unique($paradas, SORT_REGULAR))) {
    recusar('Escolha ao menos uma clínica com interrupção.');
}
foreach ($paradas as $id) {
    if (!is_string($id) || !in_array($id, $ids, true)) {
        recusar('Clínica desconhecida.');
    }
}

// Relógio: o do servidor manda. O do computador pode diferir em até 1 hora;
// nesse caso vale o "agora" que o computador usou, para o plano bater com a tela.
$rel = relogio();
if (($d['base'] ?? null) !== $rel['base']) {
    recusar('A semana mudou desde que a página foi aberta. Recarregue a página e confira o plano.');
}
$agora = $d['agora'] ?? null;
if (!is_int($agora) || abs($agora - $rel['hora']) > 1) {
    recusar('A data ou a hora deste computador não combina com a do servidor. Confira o relógio do computador e recarregue a página.');
}
$rel['hora'] = $agora;

$de = $d['de'] ?? null;
$ate = $d['ate'] ?? null;
$erroDatas = erroNasDatas($de, $ate, $rel);
if ($erroDatas !== null) {
    recusar($erroDatas);
}
['inicio' => $inicio, 'duracao' => $duracao] = periodo($de, $ate, $rel);

$motivo = $d['motivo'] ?? null;
if (!is_string($motivo) || !array_key_exists($motivo, MOTIVOS_PARADA)) {
    recusar('Escolha o motivo da interrupção.');
}

// "Outro": texto curto, obrigatório. Só para "Outro"; nos outros motivos é ignorado.
$motivoTexto = null;
if ($motivo === 'outro') {
    $motivoTexto = textoDoMotivo($d['motivo_texto'] ?? null);
    if ($motivoTexto === null) {
        recusar('Escreva o motivo da interrupção (de 3 a 120 letras).');
    }
}

$parada = montarParada($rede, $paradas, $inicio, $duracao);
$livres = $parada['vagas'];

// Turno extra: às 21h, no dia em que a parada começa ou nos dois seguintes, em clínica que não parou.
$extra = $d['extra'] ?? null;
$turnoExtra = null;
if ($extra !== null) {
    $c = $extra['clinica'] ?? null;
    $hora = $extra['hora'] ?? null;
    $hoje = intdiv($inicio, 24);
    if (!is_string($c) || !in_array($c, $ids, true) || in_array($c, $paradas, true)
        || !is_int($hora) || $hora % 24 !== 21 || $hora <= $inicio
        || intdiv($hora, 24) > $hoje + 2 || intdiv($hora, 24) % 7 === 6) {
        recusar('Turno extra inválido.');
    }
    $turnoExtra = "$c-$hora";
    $livres[$turnoExtra] = ($livres[$turnoExtra] ?? 0) + VAGAS_TURNO_EXTRA;
}

// Uma linha para cada paciente afetado, nem mais nem menos.
$sessoes = $d['sessoes'] ?? null;
if (!is_array($sessoes)) {
    recusar('Plano sem pacientes.');
}
$recebidos = array_map('strval', array_keys($sessoes));
$esperados = $parada['afetados'];
sort($recebidos);
sort($esperados);
if ($recebidos !== $esperados) {
    recusar('Os pacientes do plano não são os afetados pela interrupção. Recarregue a página.');
}

// Cada vaga precisa existir e não pode ser usada duas vezes.
$semVaga = 0;
foreach ($sessoes as $pid => $s) {
    if ($s === null) {
        $semVaga++;
        continue;
    }
    $c = $s['clinica'] ?? null;
    $hora = $s['hora'] ?? null;
    if (!is_string($c) || !is_int($hora)) {
        recusar("Vaga inválida para o paciente $pid.");
    }
    $chave = "$c-$hora";
    if (($livres[$chave] ?? 0) < 1) {
        recusar("A vaga do paciente $pid não existe, já foi usada ou é de clínica com interrupção.");
    }
    $livres[$chave]--;
}

// Transporte incluído pela coordenação: só para pacientes afetados que ainda não tinham.
$transporte = $d['transporte'] ?? [];
if (!is_array($transporte) || !array_is_list($transporte)
    || count($transporte) !== count(array_unique($transporte, SORT_REGULAR))) {
    recusar('Lista de transporte inválida.');
}
$jaTem = array_column(array_filter($rede['pacientes'], fn ($p) => $p['transporte']), 'id');
foreach ($transporte as $pid) {
    if (!is_string($pid) || !in_array($pid, $esperados, true) || in_array($pid, $jaTem, true)) {
        recusar('Transporte incluído para paciente que não está no plano ou que já tem transporte. Recarregue a página.');
    }
}
sort($transporte);

$atrasados = $d['atrasados'] ?? null;
if (!is_int($atrasados) || $atrasados < $semVaga || $atrasados > count($esperados)) {
    recusar('Número de atrasados inválido.');
}

// ---------- Salva ----------
try {
    $db->beginTransaction(); // tudo ou nada: o plano e todas as linhas juntos
    $db->prepare(
        'INSERT INTO planos (simulacao, paradas, agora, duracao, base, inicio, fim, motivo, motivo_texto, afetados, atrasados, turno_extra, transporte)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([$sim, implode(',', $paradas), $inicio, $duracao, $rel['base'], $de, $ate, $motivo, $motivoTexto, count($esperados), $atrasados, $turnoExtra,
                $transporte === [] ? null : implode(',', $transporte)]);
    $plano = (int) $db->lastInsertId();

    $linha = $db->prepare('INSERT INTO sessoes_novas (codigo, plano, paciente, clinica, hora) VALUES (?, ?, ?, ?, ?)');
    foreach ($sessoes as $pid => $s) {
        // Código sorteado para o link do paciente: nunca o número do paciente.
        $linha->execute([bin2hex(random_bytes(16)), $plano, (string) $pid, $s['clinica'] ?? null, $s['hora'] ?? null]);
    }
    $db->commit();
    responder(['plano' => ultimoPlano($db, $sim)]);
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    falhaDoBanco($e);
}
