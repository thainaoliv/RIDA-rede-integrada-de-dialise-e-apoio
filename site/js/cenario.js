// Cenário de parada usado pelas telas Rede e Pacientes.
// Guardamos só as escolhas da equipe; o plano é sempre refeito pelo calculo.js.
import { montarParada, planoGrupo, medir, turnosExtras, avaliar, saida } from "./calculo.js";
import { REGRAS, TURNOS, GRUPOS } from "./regras.js";
import { relogio, somarDias, diaMes, erroNasDatas, periodo } from "./tempo.js";

const CHAVE = "sira-cenario";
// Começa com uma parada de 3 dias a partir de hoje. "base" é a semana em que as trocas foram feitas.
export const vazio = (rel = relogio()) => ({
  paradas: [], de: rel.hoje, ate: somarDias(rel.hoje, 2), base: rel.base,
  extra: false, trocas: {}, motivo: "", motivoTexto: "",
  transporte: [], // pacientes a quem a coordenação incluiu transporte
});

// sessionStorage: memória do navegador que dura enquanto a aba estiver aberta.
// Datas de parada que já terminou voltam para o padrão (a que ainda está em andamento fica,
// porque pode ser a do plano aprovado); trocas de outra semana são descartadas.
export function lerCenario(rel = relogio()) {
  let cenario;
  try {
    cenario = { ...vazio(rel), ...JSON.parse(sessionStorage.getItem(CHAVE)) };
  } catch {
    return vazio(rel);
  }
  const { de, ate } = vazio(rel);
  const emAndamento = !erroNasDatas(cenario.de, cenario.ate, { ...rel, hoje: cenario.de }) && cenario.ate >= rel.hoje;
  if (!Array.isArray(cenario.transporte)) cenario = { ...cenario, transporte: [] };
  if (erroNasDatas(cenario.de, cenario.ate, rel) && !emAndamento) cenario = { ...cenario, de, ate, extra: false, trocas: {}, transporte: [] };
  if (cenario.base !== rel.base) cenario = { ...cenario, base: rel.base, extra: false, trocas: {} };
  return cenario;
}
export const salvarCenario = (cenario) => sessionStorage.setItem(CHAVE, JSON.stringify(cenario));

// Esta aba já tem uma parada sendo montada? Aba nova e depois de "Sair" começam sem.
export const temCenario = () => sessionStorage.getItem(CHAVE) !== null;

// A parada do último plano aprovado, para Rede e Pacientes abrirem como foram deixadas
// (depois de "Sair" ou em outra aba). null se o plano não tem datas ou a parada já acabou.
// As trocas da equipe voltam como trocas: cada paciente cuja vaga aprovada não é a sugerida
// recebe uma vaga livre na mesma clínica e no mesmo horário.
export function cenarioDoAprovado(rede, aprovado, rel = relogio()) {
  if (!aprovado?.de || aprovado.inicio == null || aprovado.ate < rel.hoje) return null;
  const cenario = {
    ...vazio(rel),
    paradas: [...aprovado.paradas], de: aprovado.de, ate: aprovado.ate,
    motivo: aprovado.motivo, motivoTexto: aprovado.motivo_texto ?? "",
    extra: Boolean(aprovado.turno_extra), transporte: [...(aprovado.transporte ?? [])],
  };
  const r = calcular(rede, cenario, rel, aprovado.inicio);
  if (!r) return null;
  const naVaga = (p, a) => { const v = r.vagaPorId[r.plano[p.id]]; return v && v.clinica === a.clinica && v.hora === a.hora; };
  const mudaram = r.afetados.filter((p) => aprovado.sessoes[p.id]?.clinica && !naVaga(p, aprovado.sessoes[p.id]));
  const ocupadas = new Set(Object.values(r.plano).filter(Boolean));
  const trocas = {};
  for (const p of mudaram) {
    const a = aprovado.sessoes[p.id];
    const v = r.vagas.find((x) => x.clinica === a.clinica && x.hora === a.hora && !ocupadas.has(x.id));
    if (!v) continue;
    trocas[p.id] = v.id;
    ocupadas.add(v.id);
  }
  return { ...cenario, trocas };
}

// "hoje", "em 21/12" ou "de 21/12 a 23/12". Vazio para planos antigos, sem datas.
export function quandoPara({ de, ate }, rel = relogio()) {
  if (!de || !ate) return "";
  if (de === ate) return de === rel.hoje ? "hoje" : `em ${diaMes(de)}`;
  return `de ${diaMes(de)} a ${diaMes(ate)}`;
}

// "Santos com interrupção de 21/12 a 23/12", "Santos e Cubatão com interrupção hoje"
export function descrever(rede, cenario, rel = relogio()) {
  const cidades = rede.clinicas.filter((c) => cenario.paradas.includes(c.id)).map((c) => c.cidade);
  const nomes = cidades.length > 1 ? `${cidades.slice(0, -1).join(", ")} e ${cidades.at(-1)}` : cidades[0];
  return `${nomes} com interrupção ${quandoPara(cenario, rel)}`.trim();
}

// Refaz o plano a partir das escolhas. Devolve null se nenhuma clínica parou ou se as datas não valem.
// O cálculo é feito "como se o agora fosse o início da parada": até lá, tudo funciona normal.
// inicioFixo: começar o cálculo numa hora dada (a da aprovação), em vez de agora.
export function calcular(rede, cenario, rel = relogio(), inicioFixo) {
  // Com inicioFixo as datas já foram conferidas na aprovação (e a parada pode ter começado ontem).
  if (!cenario.paradas.length || (inicioFixo == null && erroNasDatas(cenario.de, cenario.ate, rel))) return null;
  const clinicas = rede.clinicas;
  const porId = Object.fromEntries(clinicas.map((c) => [c.id, c]));
  const { inicio, duracao } = periodo(cenario.de, cenario.ate, rel, inicioFixo);

  // Transporte incluído pela coordenação: o paciente passa a contar como quem precisa de transporte
  // (mais tempo de preparo e hora de saída). A rede original não é alterada.
  const pedidos = new Set(cenario.transporte ?? []);
  const transporteIncluido = new Set(rede.pacientes.filter((p) => pedidos.has(p.id) && !p.transporte && cenario.paradas.includes(p.clinica)).map((p) => p.id));
  if (transporteIncluido.size) {
    rede = { ...rede, pacientes: rede.pacientes.map((p) => (transporteIncluido.has(p.id) ? { ...p, transporte: true } : p)) };
  }
  const { afetados, vagas: base } = montarParada(rede, cenario.paradas, inicio, duracao);

  // Turno extra: só é oferecido se deixa menos gente atrasada.
  const semExtra = medir(planoGrupo(afetados, base, clinicas, inicio), afetados, base, clinicas, inicio);
  const [melhor] = turnosExtras(afetados, base, clinicas, cenario.paradas, inicio);
  const extra = melhor && melhor.atrasadosAMenos > 0 ? melhor : null;
  const usarExtra = Boolean(cenario.extra && extra);
  const vagas = usarExtra ? [...base, ...extra.extra] : base;
  const plano = usarExtra ? { ...extra.plano } : planoGrupo(afetados, vagas, clinicas, inicio);

  // Trocas feitas pela equipe: só valem se a vaga existe, está livre e serve.
  const pacientePorId = Object.fromEntries(afetados.map((p) => [p.id, p]));
  const vagaPorId = Object.fromEntries(vagas.map((v) => [v.id, v]));
  const trocadas = new Set();
  for (const [pid, vid] of Object.entries(cenario.trocas)) {
    const p = pacientePorId[pid], v = vagaPorId[vid];
    if (!p || !v) continue;
    const ocupada = Object.entries(plano).some(([outro, x]) => x === vid && outro !== pid);
    if (ocupada || !avaliar(p, v, porId[v.clinica], inicio).serve) continue;
    plano[pid] = vid;
    trocadas.add(pid);
  }

  const medida = medir(plano, afetados, vagas, clinicas, inicio);
  const recebem = {};
  for (const vid of Object.values(plano)) if (vid) recebem[vagaPorId[vid].clinica] = (recebem[vagaPorId[vid].clinica] || 0) + 1;

  return { afetados, vagas, vagaPorId, porId, plano, medida, semExtra, extra, usarExtra, recebem, trocadas, transporteIncluido, inicio, duracao, rel };
}

// Os dados de cada paciente que a tela mostra.
export function detalhar(r, p) {
  const v = r.vagaPorId[r.plano[p.id]];
  const c = v && r.porId[v.clinica];
  const av = v && avaliar(p, v, c, r.inicio);
  const excesso = v ? Math.max(0, av.espera - REGRAS.limiteHoras) : null;
  return {
    p, v, c, av, excesso,
    atrasado: !v || excesso > 0,
    passou: r.rel.hora - p.ultima > REGRAS.limiteHoras, // já passou do prazo agora
    saida: v && p.transporte ? saida(v, av.viagem) : null,
    trocada: r.trocadas.has(p.id),
    transporteIncluido: r.transporteIncluido.has(p.id),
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
    .map((v) => ({ v, c: r.porId[v.clinica], av: avaliar(p, v, r.porId[v.clinica], r.inicio) }))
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
// a última antes da parada (feita, faltou ou, se ainda vai acontecer, marcada), a nova vaga (ou sem vaga)
// e a próxima marcada.
export function sessoes(r, p, v) {
  const agenda = [0, 1, 2, 3].flatMap((s) => GRUPOS[p.grupo].map((d) => s * 168 + d * 24 + TURNOS[p.turno]));
  const antes = agenda.filter((h) => h < r.inicio);
  const lista = [p.faltou ? { hora: antes.at(-1), estado: "faltou" }
    : { hora: p.ultima, estado: p.ultima < r.rel.hora ? "feita" : "marcada" }];
  lista.push(v ? { hora: v.hora, estado: "nova" } : { hora: p.perdida, estado: "semvaga" });
  const proxima = agenda.find((h) => h > p.perdida && (!v || h > v.hora));
  if (proxima) lista.push({ hora: proxima, estado: "marcada" });
  return lista;
}

// Iguais a MOTIVOS_PARADA em api/dados.php.
export const MOTIVOS = {
  agua: "Falta de água",
  energia: "Falta de energia",
  maquina: "Máquina com defeito",
  chuva_estrada: "Chuva ou estrada",
  obra: "Obra",
  outro: "Outro",
};

// "Falta de água" ou, para Outro, o texto escrito pela equipe.
export const nomeDoMotivo = (motivo, texto) => (motivo === "outro" && texto ? `Outro: ${texto}` : MOTIVOS[motivo] ?? "");

// Texto do "Outro" como o servidor guarda: sem espaços a mais.
export const limparTexto = (texto) => (texto ?? "").replace(/\s+/g, " ").trim();

// O plano da tela, no formato que o servidor guarda: paciente → clínica e hora (ou null).
export function sessoesDoPlano(r) {
  return Object.fromEntries(r.afetados.map((p) => {
    const v = r.vagaPorId[r.plano[p.id]];
    return [p.id, v ? { clinica: v.clinica, hora: v.hora } : null];
  }));
}

// Pacientes com transporte incluído pela coordenação, em ordem, como o servidor guarda.
export const transporteDoPlano = (r) => [...r.transporteIncluido].sort();

// O plano da tela (com o motivo, as datas e o transporte incluído) é o mesmo que foi aprovado?
export function mesmoPlano(r, cenario, aprovado) {
  if (!r || !aprovado || cenario.motivo !== aprovado.motivo) return false;
  if (cenario.motivo === "outro" && limparTexto(cenario.motivoTexto) !== aprovado.motivo_texto) return false;
  const iguais = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!iguais([...cenario.paradas].sort(), [...aprovado.paradas].sort())) return false;
  if (cenario.de !== aprovado.de || cenario.ate !== aprovado.ate) return false;
  if (!iguais(transporteDoPlano(r), [...(aprovado.transporte ?? [])].sort())) return false;
  const tela = sessoesDoPlano(r);
  return Object.keys(tela).length === Object.keys(aprovado.sessoes).length &&
    Object.entries(tela).every(([pid, s]) => {
      const a = aprovado.sessoes[pid];
      return a && (s ? a.clinica === s.clinica && a.hora === s.hora : a.clinica === null);
    });
}

// O plano da tela. Se a parada (clínicas, datas e motivo) é a do plano aprovado, o plano é refeito
// com o "agora" da aprovação: assim continua igual ao aprovado, mesmo horas depois.
// Qualquer mudança (outra data, outro motivo, uma troca) volta a usar a hora atual.
export function calcularTela(rede, cenario, rel, aprovado) {
  const agora = calcular(rede, cenario, rel);
  if (!aprovado?.de || aprovado.inicio == null || (agora && mesmoPlano(agora, cenario, aprovado))) return agora;
  const congelado = calcular(rede, cenario, rel, aprovado.inicio);
  return mesmoPlano(congelado, cenario, aprovado) ? congelado : agora;
}

// ---------- Paradas informadas pelas clínicas ----------

// Decisão de 21/12/2026: se a clínica informa de novo, a mais recente (id maior) substitui as anteriores dela.
export function substituida(i, informadas) {
  return informadas.some((o) => o.clinica === i.clinica && o.id > i.id);
}

// As que ainda pedem plano: são as mais recentes de cada clínica, não acabaram
// e o plano aprovado ainda não cobre. Cobre quando inclui a clínica e foi aprovado depois
// de a clínica informar (com datas que se cruzam), ou quando tem exatamente as mesmas datas.
// Informada depois da aprovação, com outras datas, é uma correção: pede plano novo.
export function paradasPendentes(informadas, aprovado, rel = relogio()) {
  const coberta = (i) => aprovado?.de && aprovado.paradas.includes(i.clinica) && (
    (aprovado.de === i.de && aprovado.ate === i.ate)
    || (!(i.informada_em > aprovado.aprovado_em) && aprovado.de <= i.ate && aprovado.ate >= i.de));
  return informadas.filter((i) => i.de && i.ate >= rel.hoje && !coberta(i) && !substituida(i, informadas));
}

// "Preparar plano": a parada informada vira a parada da Rede (a que já começou conta a partir de hoje).
export function cenarioDaInformada(i, rel = relogio()) {
  return { ...vazio(rel), paradas: [i.clinica], de: i.de < rel.hoje ? rel.hoje : i.de, ate: i.ate, motivo: i.motivo, motivoTexto: i.motivo_texto ?? "" };
}
