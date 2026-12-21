<?php
declare(strict_types=1);

// Dados da rede vindos do banco e a parte do cálculo que o servidor precisa
// para conferir um plano. Não escreve nada na tela: só funções e constantes.

// Iguais a site/js/regras.js e site/js/tempo.js.
const FUSO = 'America/Sao_Paulo';
const DIAS_ATE_INICIO = 3;                        // a parada começa de hoje até daqui a 3 dias
const DIAS_DE_PARADA = 3;                         // e dura no máximo 3 dias
const TURNOS = [6, 11, 16];
const GRUPOS = [[0, 2, 4], [1, 3, 5]];           // seg/qua/sex e ter/qui/sáb
const VAGAS_TURNO_EXTRA = 6;                      // igual a turnosExtras em calculo.js

const MOTIVOS_PARADA = [
    'agua' => 'Falta de água',
    'energia' => 'Falta de energia',
    'maquina' => 'Máquina com defeito',
    'chuva_estrada' => 'Chuva ou estrada',
    'obra' => 'Obra',
    'outro' => 'Outro',
];

// ---------- Relógio: igual a site/js/tempo.js ----------
// As horas do cálculo contam a partir da segunda-feira, 0h, da semana anterior (a "base").

// O relógio de agora, no horário de Brasília.
function relogio(): array
{
    $agora = new DateTimeImmutable('now', new DateTimeZone(FUSO));
    $hoje = $agora->setTime(0, 0);
    $base = $hoje->modify('-' . ((int) $hoje->format('N') + 6) . ' days'); // N: segunda = 1
    return [
        'base' => $base->format('Y-m-d'),
        'hoje' => $hoje->format('Y-m-d'),
        'hora' => (int) ceil(($agora->getTimestamp() - $base->getTimestamp()) / 3600),
    ];
}

// Dias entre duas datas "2026-12-21", contados em UTC para não depender de fuso.
function diasEntre(string $de, string $ate): int
{
    return intdiv(strtotime("$ate 00:00 UTC") - strtotime("$de 00:00 UTC"), 86400);
}

function somarDias(string $data, int $dias): string
{
    return gmdate('Y-m-d', strtotime("$data 00:00 UTC") + $dias * 86400);
}

// "2026-12-21" → horas da base até a meia-noite desse dia.
function horaDoDia(array $rel, string $data): int
{
    return diasEntre($rel['base'], $data) * 24;
}

// Motivo do erro nas datas da parada, ou null se estiverem certas.
function erroNasDatas(mixed $de, mixed $ate, array $rel): ?string
{
    $valida = static function (mixed $t): bool {
        if (!is_string($t) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $t)) {
            return false;
        }
        $d = DateTimeImmutable::createFromFormat('!Y-m-d', $t);
        return $d !== false && $d->format('Y-m-d') === $t; // recusa 31/02
    };
    if (!$valida($de) || !$valida($ate)) {
        return 'Escolha as datas da interrupção.';
    }
    if ($de < $rel['hoje']) {
        return 'A interrupção não pode começar antes de hoje.';
    }
    if ($de > somarDias($rel['hoje'], DIAS_ATE_INICIO)) {
        return 'A interrupção precisa começar em até ' . DIAS_ATE_INICIO . ' dias.';
    }
    if ($ate < $de) {
        return 'A data final vem antes da data de início.';
    }
    if ($ate > somarDias($de, DIAS_DE_PARADA - 1)) {
        return 'A interrupção pode durar no máximo ' . DIAS_DE_PARADA . ' dias.';
    }
    return null;
}

// Começa agora (se for hoje) ou às 0h do dia escolhido; vai até a meia-noite do último dia.
function periodo(string $de, string $ate, array $rel): array
{
    $inicio = $de === $rel['hoje'] ? $rel['hora'] : horaDoDia($rel, $de);
    return ['inicio' => $inicio, 'duracao' => horaDoDia($rel, $ate) + 24 - $inicio];
}

// Limpa o texto do motivo "Outro": tira espaços a mais e caracteres de controle.
// Devolve null se ficar com menos de 3 ou mais de 120 letras.
function textoDoMotivo(mixed $texto): ?string
{
    if (!is_string($texto)) {
        return null;
    }
    $texto = trim((string) preg_replace('/\s+/u', ' ', (string) preg_replace('/[\x00-\x1F\x7F]/u', ' ', $texto)));
    $tamanho = mb_strlen($texto);
    return $tamanho >= 3 && $tamanho <= 120 ? $texto : null;
}

// A rede no mesmo formato de site/dados/rede.json, com as vagas que a
// clínica mudou nesta simulação.
function carregarRede(PDO $db, string $simulacao): array
{
    $clinicas = [];
    $livres = [];
    foreach ($db->query('SELECT id, nome, cidade, x, y, maquinas FROM clinicas ORDER BY ordem') as $c) {
        $clinicas[] = [
            'id' => $c['id'],
            'nome' => $c['nome'],
            'cidade' => $c['cidade'],
            'x' => (float) $c['x'],
            'y' => (float) $c['y'],
            'maquinas' => (int) $c['maquinas'],
        ];
        $livres[$c['id']] = [[0, 0, 0], [0, 0, 0]];
    }

    foreach ($db->query('SELECT clinica, grupo, turno, quantidade FROM livres') as $l) {
        $livres[$l['clinica']][(int) $l['grupo']][(int) $l['turno']] = (int) $l['quantidade'];
    }
    $alteradas = $db->prepare('SELECT clinica, grupo, turno, quantidade FROM vagas_alteradas WHERE simulacao = ?');
    $alteradas->execute([$simulacao]);
    foreach ($alteradas as $l) {
        $livres[$l['clinica']][(int) $l['grupo']][(int) $l['turno']] = (int) $l['quantidade'];
    }

    $pacientes = [];
    $consulta = 'SELECT id, clinica, grupo, turno, x, y, faltou, prioridade, transporte FROM pacientes ORDER BY id';
    foreach ($db->query($consulta) as $p) {
        $pacientes[] = [
            'clinica' => $p['clinica'],
            'grupo' => (int) $p['grupo'],
            'turno' => (int) $p['turno'],
            'x' => (float) $p['x'],
            'y' => (float) $p['y'],
            'faltou' => (bool) $p['faltou'],
            'prioridade' => (bool) $p['prioridade'],
            'transporte' => (bool) $p['transporte'],
            'id' => $p['id'],
        ];
    }

    return ['clinicas' => $clinicas, 'pacientes' => $pacientes, 'livres' => $livres];
}

// Cópia da parte de montarParada (site/js/calculo.js) que o servidor usa:
// quem perde a sessão e quantas vagas livres há em cada clínica e horário.
// Devolve ['afetados' => ['001', ...], 'vagas' => ['cedro-254' => 3, ...]].
function montarParada(array $rede, array $paradas, int $agora, int $duracao): array
{
    $afetados = [];
    foreach ($rede['pacientes'] as $p) {
        if (!in_array($p['clinica'], $paradas, true)) {
            continue;
        }
        $perdida = null;
        for ($s = 0; $s < 4 && $perdida === null; $s++) {
            foreach (GRUPOS[$p['grupo']] as $d) {
                $h = $s * 168 + $d * 24 + TURNOS[$p['turno']];
                if ($h >= $agora) {
                    $perdida = $h;
                    break;
                }
            }
        }
        if ($perdida !== null && $perdida < $agora + $duracao) {
            $afetados[] = $p['id'];
        }
    }

    $vagas = [];
    $hoje = intdiv($agora, 24);
    foreach ($rede['clinicas'] as $c) {
        if (in_array($c['id'], $paradas, true)) {
            continue;
        }
        for ($dia = $hoje; $dia < $hoje + 8; $dia++) {
            if ($dia % 7 === 6) {
                continue; // domingo fechado
            }
            $g = in_array($dia % 7, GRUPOS[0], true) ? 0 : 1;
            foreach (TURNOS as $t => $h) {
                $hora = $dia * 24 + $h;
                if ($hora <= $agora || $hora > $agora + 168) {
                    continue;
                }
                $n = $rede['livres'][$c['id']][$g][$t];
                if ($n > 0) {
                    $vagas["{$c['id']}-$hora"] = ($vagas["{$c['id']}-$hora"] ?? 0) + $n;
                }
            }
        }
    }

    return ['afetados' => $afetados, 'vagas' => $vagas];
}

// Pacientes com transporte incluído pela coordenação, guardados como "006,009".
function listaDeTransporte(?string $texto): array
{
    return $texto === null || $texto === '' ? [] : explode(',', $texto);
}

// Último plano aprovado nesta simulação, com uma linha por paciente. null se não houver.
// As horas guardadas contam a partir da base do dia da aprovação; aqui elas passam
// para a base de hoje (a base muda toda segunda-feira).
function ultimoPlano(PDO $db, string $simulacao): ?array
{
    $consulta = $db->prepare(
        'SELECT id, paradas, agora, duracao, base, inicio, fim, motivo, motivo_texto, afetados, atrasados, turno_extra, transporte,
                UNIX_TIMESTAMP(aprovado_em) AS aprovado_em
         FROM planos WHERE simulacao = ? ORDER BY id DESC LIMIT 1'
    );
    $consulta->execute([$simulacao]);
    $plano = $consulta->fetch();
    if (!$plano) {
        return null;
    }

    $desvio = $plano['base'] === null ? 0 : horaDoDia(relogio(), $plano['base']);

    $linhas = $db->prepare(
        'SELECT paciente, clinica, hora, codigo, resposta FROM sessoes_novas WHERE plano = ? ORDER BY paciente'
    );
    $linhas->execute([$plano['id']]);
    $sessoes = [];
    foreach ($linhas as $l) {
        $sessoes[$l['paciente']] = [
            'clinica' => $l['clinica'],
            'hora' => $l['hora'] === null ? null : (int) $l['hora'] + $desvio,
            'codigo' => $l['codigo'],
            'resposta' => $l['resposta'],
        ];
    }

    return [
        'id' => (int) $plano['id'],
        'paradas' => explode(',', $plano['paradas']),
        'de' => $plano['inicio'],   // null nos planos antigos, de antes do calendário
        'ate' => $plano['fim'],
        'duracao' => (int) $plano['duracao'],
        'inicio' => (int) $plano['agora'] + $desvio,   // hora em que o cálculo começou, na base de hoje
        'motivo' => $plano['motivo'],
        'motivo_texto' => $plano['motivo_texto'],
        'afetados' => (int) $plano['afetados'],
        'atrasados' => (int) $plano['atrasados'],
        'turno_extra' => $plano['turno_extra'] === null ? null
            : preg_replace_callback('/-(\d+)$/', fn ($m) => '-' . ((int) $m[1] + $desvio), $plano['turno_extra']),
        'transporte' => listaDeTransporte($plano['transporte']),
        'aprovado_em' => (int) $plano['aprovado_em'],
        'sessoes' => $sessoes,
    ];
}
