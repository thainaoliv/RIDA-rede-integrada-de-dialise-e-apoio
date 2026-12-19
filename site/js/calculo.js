// Nucleo do sistema: quem perdeu a sessao, quais vagas servem e qual e o melhor plano.
// Nao usa internet, banco nem biblioteca. Horas contadas a partir da segunda-feira, 0h, da semana anterior.
import { REGRAS, TURNOS, GRUPOS } from "./regras.js";

const SEM_VAGA = 1e9;
const porId = (lista) => Object.fromEntries(lista.map((x) => [x.id, x]));
const peso = (p) => (p.prioridade ? REGRAS.pesoPrioridade : 1);

export function montarParada(rede, paradas, agora, duracao) {
  const parou = new Set(paradas);
  const afetados = [];
  for (const p of rede.pacientes) {
    if (!parou.has(p.clinica)) continue;
    const agenda = [0, 1, 2, 3].flatMap((s) => GRUPOS[p.grupo].map((d) => s * 168 + d * 24 + TURNOS[p.turno]));
    const antes = agenda.filter((h) => h < agora);
    const perdida = agenda.find((h) => h >= agora);
    if (perdida < agora + duracao) {
      const ultima = antes.at(p.faltou ? -2 : -1);
      afetados.push({ ...p, ultima, perdida, vencido: agora + REGRAS.vencidoMargem - ultima > REGRAS.limiteHoras });
    }
  }
  const vagas = [];
  const hoje = Math.floor(agora / 24);
  for (const c of rede.clinicas) {
    if (parou.has(c.id)) continue;
    for (let dia = hoje; dia < hoje + 8; dia++) {
      if (dia % 7 === 6) continue; // domingo fechado
      const g = GRUPOS[0].includes(dia % 7) ? 0 : 1;
      TURNOS.forEach((h, t) => {
        const hora = dia * 24 + h;
        if (hora <= agora || hora > agora + 168) return;
        for (let n = 0; n < rede.livres[c.id][g][t]; n++) vagas.push({ id: `${c.id}-${hora}-${n}`, clinica: c.id, hora });
      });
    }
  }
  return { afetados, vagas };
}

export function avaliar(p, v, c, agora) {
  const km = Math.hypot(p.x - c.x, p.y - c.y);
  const viagem = km * REGRAS.minutosPorKm;
  const preparo = p.transporte ? REGRAS.preparoTransporteMin : REGRAS.preparoMin;
  const espera = v.hora - p.ultima;
  const serve =
    km <= REGRAS.kmMaximo &&
    espera >= REGRAS.intervaloMinimo &&
    v.hora * 60 >= agora * 60 + preparo + viagem + REGRAS.chegarAntesMin &&
    v.hora % 24 >= (p.depoisDas ?? 0);
  return { km, viagem, espera, serve };
}

// Minuto em que o transporte deve sair da casa do paciente.
export const saida = (v, viagem) => v.hora * 60 - REGRAS.chegarAntesMin - Math.ceil(viagem);

// Quanto menor, melhor. Atraso pesa mais que distancia longa, que pesa mais que km.
// modo: "protege" (quem ja passou do limite vai primeiro) ou "menos_atrasos" (menos gente acima do limite).
export function custo(p, { km, espera, serve }, modo = "protege") {
  if (!serve) return Infinity;
  const excesso = Math.max(0, espera - REGRAS.limiteHoras);
  const atraso =
    modo === "protege" && p.vencido
      ? REGRAS.vencidoPorHora * excesso
      : excesso && REGRAS.atrasoFixo + REGRAS.atrasoPorHora * excesso;
  const viagem = (km > REGRAS.kmPerto ? 100 : 0) + 0.05 * km;
  return peso(p) * atraso + viagem * (p.prioridade || p.transporte ? REGRAS.pesoViagem : 1);
}

// Algoritmo hungaro: uma coluna por linha, com a menor soma. Precisa de colunas >= linhas.
export function atribuir(m) {
  const n = m.length;
  if (!n) return [];
  const k = m[0].length;
  const u = new Float64Array(n + 1), v = new Float64Array(k + 1);
  const dono = new Int32Array(k + 1), caminho = new Int32Array(k + 1);
  for (let i = 1; i <= n; i++) {
    dono[0] = i;
    let j0 = 0;
    const menor = new Float64Array(k + 1).fill(Infinity);
    const usada = new Uint8Array(k + 1);
    do {
      usada[j0] = 1;
      const i0 = dono[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= k; j++) {
        if (usada[j]) continue;
        const c = m[i0 - 1][j - 1] - u[i0] - v[j];
        if (c < menor[j]) { menor[j] = c; caminho[j] = j0; }
        if (menor[j] < delta) { delta = menor[j]; j1 = j; }
      }
      for (let j = 0; j <= k; j++) {
        if (usada[j]) { u[dono[j]] += delta; v[j] -= delta; } else menor[j] -= delta;
      }
      j0 = j1;
    } while (dono[j0] !== 0);
    do { const j1 = caminho[j0]; dono[j0] = dono[j1]; j0 = j1; } while (j0);
  }
  const r = new Array(n).fill(-1);
  for (let j = 1; j <= k; j++) if (dono[j]) r[dono[j] - 1] = j - 1;
  return r;
}

// Planos sao { idDoPaciente: idDaVaga ou null }.
export function planoGrupo(pacientes, vagas, clinicas, agora, modo) {
  const c = porId(clinicas);
  const m = pacientes.map((p) => [
    ...vagas.map((v) => custo(p, avaliar(p, v, c[v.clinica], agora), modo)),
    ...pacientes.map(() => SEM_VAGA * peso(p)),
  ]);
  const r = atribuir(m);
  return Object.fromEntries(pacientes.map((p, i) => [p.id, vagas[r[i]]?.id ?? null]));
}

// metodo: "perto", "primeira" ou "espera".
export function planoFila(metodo, pacientes, vagas, clinicas, agora) {
  const c = porId(clinicas), usadas = new Set(), plano = {};
  const fila = metodo === "espera" ? [...pacientes].sort((a, b) => a.ultima - b.ultima) : pacientes;
  for (const p of fila) {
    const melhor = vagas
      .filter((v) => !usadas.has(v.id))
      .map((v) => ({ v, ...avaliar(p, v, c[v.clinica], agora) }))
      .filter((o) => o.serve)
      .sort((a, b) => (metodo === "perto" ? a.km - b.km || a.espera - b.espera : a.espera - b.espera || a.km - b.km))[0];
    plano[p.id] = melhor?.v.id ?? null;
    if (melhor) usadas.add(melhor.v.id);
  }
  return plano;
}

export function medir(plano, pacientes, vagas, clinicas, agora, modo) {
  const c = porId(clinicas), vs = porId(vagas), usadas = new Set();
  const r = { afetados: pacientes.length, atrasados: 0, muitoAtrasados: 0, prioridadeAtrasada: 0, semVaga: 0, maiorEspera: 0, km: 0, custo: 0, erros: [] };
  for (const p of pacientes) {
    const v = vs[plano[p.id]];
    let atrasado = true, muito = true;
    if (!v) { r.semVaga++; r.custo += SEM_VAGA * peso(p); }
    else {
      const a = avaliar(p, v, c[v.clinica], agora);
      if (!a.serve) r.erros.push(`${p.id} nao pode usar ${v.id}`);
      if (usadas.has(v.id)) r.erros.push(`${v.id} usada duas vezes`);
      usadas.add(v.id);
      atrasado = a.espera > REGRAS.limiteHoras;
      muito = a.espera > REGRAS.limiteLongo;
      r.km += a.km;
      r.maiorEspera = Math.max(r.maiorEspera, a.espera);
      r.custo += custo(p, a, modo);
    }
    r.atrasados += atrasado;
    r.muitoAtrasados += muito;
    r.prioridadeAtrasada += atrasado && !!p.prioridade;
  }
  return r;
}

// Testa um turno das 21h em cada clinica, hoje e nos dois dias seguintes. Devolve os melhores.
export function turnosExtras(pacientes, vagas, clinicas, paradas, agora, quantas = 6, modo) {
  const antes = medir(planoGrupo(pacientes, vagas, clinicas, agora, modo), pacientes, vagas, clinicas, agora, modo);
  const opcoes = [];
  for (const c of clinicas) {
    if (paradas.includes(c.id)) continue;
    for (let d = 0; d < 3; d++) {
      const dia = Math.floor(agora / 24) + d, hora = dia * 24 + 21;
      if (dia % 7 === 6 || hora <= agora) continue;
      const extra = Array.from({ length: quantas }, (_, n) => ({ id: `${c.id}-${hora}-extra${n}`, clinica: c.id, hora }));
      const todas = [...vagas, ...extra];
      const plano = planoGrupo(pacientes, todas, clinicas, agora, modo);
      const r = medir(plano, pacientes, todas, clinicas, agora, modo);
      opcoes.push({ clinica: c.id, hora, extra, plano, medida: r, atrasadosAMenos: antes.atrasados - r.atrasados });
    }
  }
  return opcoes.sort((a, b) => a.medida.custo - b.medida.custo);
}
