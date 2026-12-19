// Cenário de parada usado pelas telas Rede e Pacientes.
// Guardamos só as escolhas da equipe; o plano é sempre refeito pelo calculo.js.
import { montarParada, planoGrupo, medir, turnosExtras, avaliar, saida } from "./calculo.js";
import { REGRAS, TURNOS, GRUPOS } from "./regras.js";

export const AGORA = 250; // quinta, 10h
// "Só hoje" vai das 10h até a meia-noite. Igual a python/gerar.py.
export const DURACOES = { hoje: 14, tres: 72 };

const CHAVE = "sira-cenario";
export const vazio = () => ({ paradas: [], duracao: "tres", extra: false, trocas: {} });

// sessionStorage: memória do navegador que dura enquanto a aba estiver aberta.
export function lerCenario() {
  try {
    return { ...vazio(), ...JSON.parse(sessionStorage.getItem(CHAVE)) };
  } catch {
    return vazio();
  }
}
export const salvarCenario = (cenario) => sessionStorage.setItem(CHAVE, JSON.stringify(cenario));

// "Santos parada por 3 dias", "Santos e Cubatão paradas só hoje"
export function descrever(rede, cenario) {
  const cidades = rede.clinicas.filter((c) => cenario.paradas.includes(c.id)).map((c) => c.cidade);
  const nomes = cidades.length > 1 ? `${cidades.slice(0, -1).join(", ")} e ${cidades.at(-1)}` : cidades[0];
  return `${nomes} ${cidades.length > 1 ? "paradas" : "parada"} ${cenario.duracao === "hoje" ? "só hoje" : "por 3 dias"}`;
}

// Refaz o plano a partir das escolhas. Devolve null se nenhuma clínica parou.
export function calcular(rede, cenario) {
  if (!cenario.paradas.length) return null;
  const clinicas = rede.clinicas;
  const porId = Object.fromEntries(clinicas.map((c) => [c.id, c]));
  const { afetados, vagas: base } = montarParada(rede, cenario.paradas, AGORA, DURACOES[cenario.duracao]);

  // Turno extra: só é oferecido se deixa menos gente atrasada.
  const semExtra = medir(planoGrupo(afetados, base, clinicas, AGORA), afetados, base, clinicas, AGORA);
  const [melhor] = turnosExtras(afetados, base, clinicas, cenario.paradas, AGORA);
  const extra = melhor && melhor.atrasadosAMenos > 0 ? melhor : null;
  const usarExtra = Boolean(cenario.extra && extra);
  const vagas = usarExtra ? [...base, ...extra.extra] : base;
  const plano = usarExtra ? { ...extra.plano } : planoGrupo(afetados, vagas, clinicas, AGORA);

  // Trocas feitas pela equipe: só valem se a vaga existe, está livre e serve.
  const pacientePorId = Object.fromEntries(afetados.map((p) => [p.id, p]));
  const vagaPorId = Object.fromEntries(vagas.map((v) => [v.id, v]));
  const trocadas = new Set();
  for (const [pid, vid] of Object.entries(cenario.trocas)) {
    const p = pacientePorId[pid], v = vagaPorId[vid];
    if (!p || !v) continue;
    const ocupada = Object.entries(plano).some(([outro, x]) => x === vid && outro !== pid);
    if (ocupada || !avaliar(p, v, porId[v.clinica], AGORA).serve) continue;
    plano[pid] = vid;
    trocadas.add(pid);
  }

  const medida = medir(plano, afetados, vagas, clinicas, AGORA);
  const recebem = {};
  for (const vid of Object.values(plano)) if (vid) recebem[vagaPorId[vid].clinica] = (recebem[vagaPorId[vid].clinica] || 0) + 1;

  return { afetados, vagas, vagaPorId, porId, plano, medida, semExtra, extra, usarExtra, recebem, trocadas };
}

// Os dados de cada paciente que a tela mostra.
export function detalhar(r, p) {
  const v = r.vagaPorId[r.plano[p.id]];
  const c = v && r.porId[v.clinica];
  const av = v && avaliar(p, v, c, AGORA);
  const excesso = v ? Math.max(0, av.espera - REGRAS.limiteHoras) : null;
  return {
    p, v, c, av, excesso,
    atrasado: !v || excesso > 0,
    passou: AGORA - p.ultima > REGRAS.limiteHoras, // já passou do prazo agora
    saida: v && p.transporte ? saida(v, av.viagem) : null,
    trocada: r.trocadas.has(p.id),
  };
}

// Vagas livres que servem para o paciente, para a troca: no prazo primeiro, depois as que atrasam menos,
// depois as de viagem mais curta. Duas vagas na mesma clínica e no mesmo horário aparecem uma vez só.
export function opcoesDeTroca(r, p, limite = 6) {
  const usadas = new Set(Object.entries(r.plano).filter(([pid, vid]) => vid && pid !== p.id).map(([, vid]) => vid));
  const atual = r.vagaPorId[r.plano[p.id]];
  const vistas = new Set(atual ? [`${atual.clinica}-${atual.hora}`] : []);
  return r.vagas
    .filter((v) => !usadas.has(v.id))
    .map((v) => ({ v, c: r.porId[v.clinica], av: avaliar(p, v, r.porId[v.clinica], AGORA) }))
    .filter((o) => o.av.serve)
    .map((o) => ({ ...o, excesso: Math.max(0, o.av.espera - REGRAS.limiteHoras) }))
    .sort((a, b) => a.excesso - b.excesso || a.av.viagem - b.av.viagem || a.v.hora - b.v.hora)
    .filter((o) => {
      const chave = `${o.v.clinica}-${o.v.hora}`;
      if (vistas.has(chave)) return false;
      vistas.add(chave);
      return true;
    })
    .slice(0, limite);
}

// Sessões da semana do paciente, para a função semana():
// a última (feita ou faltou), a nova vaga (ou sem vaga) e a próxima marcada.
export function sessoes(p, v) {
  const agenda = [0, 1, 2, 3].flatMap((s) => GRUPOS[p.grupo].map((d) => s * 168 + d * 24 + TURNOS[p.turno]));
  const antes = agenda.filter((h) => h < AGORA);
  const lista = [p.faltou ? { hora: antes.at(-1), estado: "faltou" } : { hora: p.ultima, estado: "feita" }];
  lista.push(v ? { hora: v.hora, estado: "nova" } : { hora: p.perdida, estado: "semvaga" });
  const proxima = agenda.find((h) => h > p.perdida && (!v || h > v.hora));
  if (proxima) lista.push({ hora: proxima, estado: "marcada" });
  return lista;
}
