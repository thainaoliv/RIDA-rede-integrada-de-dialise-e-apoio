// Tela Unidades: números de cada clínica da rede e o detalhe de uma clínica.
// Os números vêm do banco (ou de rede.json no modo sem banco); a situação (parada ou recebe) vem do plano montado na Rede.
import { lerCenario, salvarCenario, calcularTela, temCenario, cenarioDoAprovado, quandoPara, nomeDoMotivo, substituida } from "./cenario.js";
import { relogio } from "./tempo.js";
import { horario } from "./tela.js";
import { TURNOS, GRUPOS } from "./regras.js";

export const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb"];
export const diasDoGrupo = (g) => GRUPOS[g].map((d) => DIAS[d]).join("/");

// Um "lugar" é uma máquina num turno, nos 3 dias do grupo. Cada paciente ocupa um lugar.
export function resumo(rede, r = null, paradas = []) {
  return rede.clinicas.map((c) => {
    const pacientes = rede.pacientes.filter((p) => p.clinica === c.id);
    const lugares = c.maquinas * GRUPOS.length * TURNOS.length;
    const livres = rede.livres[c.id].flat().reduce((a, b) => a + b, 0);
    return {
      c,
      pacientes,
      lugares,
      livres,
      lotacao: (lugares - livres) / lugares,
      transporte: pacientes.filter((p) => p.transporte).length,
      prioridade: pacientes.filter((p) => p.prioridade).length,
      faltou: pacientes.filter((p) => p.faltou).length,
      parada: paradas.includes(c.id),
      recebe: r?.recebem[c.id] ?? 0,
    };
  });
}

// ---------- Histórico de paradas ----------

// 51 → "2 dias e 3 h"; 15 → "15 h"; 72 → "3 dias".
export function duracaoPorExtenso(horas) {
  const dias = Math.floor(horas / 24), resto = horas % 24;
  const d = dias === 1 ? "1 dia" : `${dias} dias`;
  return !dias ? `${resto} h` : resto ? `${d} e ${resto} h` : d;
}

// Uma linha por plano aprovado e por parada informada, da mais recente para a mais antiga.
// O plano mais novo é o que está em vigor; os outros foram substituídos.
export function linhasDoHistorico({ planos, informadas }, clinicas, rel = relogio()) {
  const nome = (id) => { const c = clinicas.find((x) => x.id === id); return c ? `${c.cidade} (${c.nome})` : id; };
  const vigente = Math.max(0, ...planos.map((p) => p.id));
  return [
    ...planos.map((p) => ({
      quando: p.aprovado_em,
      clinicas: p.paradas.map(nome).join(", "),
      periodo: quandoPara(p, rel) || "—",
      duracao: duracaoPorExtenso(p.duracao),
      motivo: nomeDoMotivo(p.motivo, p.motivo_texto),
      quem: "Coordenação (plano aprovado)",
      afetados: p.afetados,
      atrasados: p.atrasados,
      situacao: p.id === vigente ? "Em vigor" : "Substituído",
    })),
    ...informadas.map((i) => ({
      quando: i.informada_em,
      clinicas: nome(i.clinica),
      periodo: quandoPara(i, rel) || "—",
      duracao: duracaoPorExtenso(i.duracao),
      motivo: nomeDoMotivo(i.motivo, i.motivo_texto),
      quem: `Clínica ${i.nome} (interrupção informada)`,
      afetados: null,
      atrasados: null,
      situacao: substituida(i, informadas) ? "Substituída" : "Informada",
    })),
  ].sort((a, b) => b.quando - a.quando);
}

// ---------- Tela ----------

const $ = (id) => document.getElementById(id);
const porcento = (x) => `${Math.round(x * 100)}%`;
let rede;
let linhas;
let historico = null; // { planos, informadas } ou { erro }; lido ao abrir a aba
const verHistorico = () => location.hash === "#historico";

function novo(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

function etiquetaSituacao(u) {
  if (u.parada) return novo("span", "✕ Interrupção", "etiqueta atraso");
  if (u.recebe) return novo("span", `Recebe ${u.recebe} ${u.recebe === 1 ? "paciente" : "pacientes"}`, "etiqueta prioridade");
  return novo("span", "Funcionando", "etiqueta neutra");
}

function desenharGeral() {
  const total = linhas.reduce((t, u) => ({ p: t.p + u.pacientes.length, m: t.m + u.c.maquinas, l: t.l + u.lugares, v: t.v + u.livres }), { p: 0, m: 0, l: 0, v: 0 });
  $("total-clinicas").textContent = `${linhas.length} clínicas`;
  $("total").textContent = ` · ${total.p} pacientes · ${total.m} máquinas · lotação ${porcento((total.l - total.v) / total.l)} · ${total.v} lugares livres`;

  $("linhas").replaceChildren(...linhas.map((u) => {
    const tr = novo("tr", undefined, location.hash === `#${u.c.id}` ? "escolhida" : "");
    // A linha inteira abre a agenda. O link do nome é o caminho pelo teclado.
    tr.addEventListener("click", (e) => { if (!e.target.closest("a")) location.hash = u.c.id; });
    const th = novo("th");
    th.scope = "row";
    const link = novo("a", u.c.cidade);
    link.href = `#${u.c.id}`;
    link.setAttribute("aria-label", `${u.c.cidade}, clínica ${u.c.nome}: ver agenda`);
    th.append(link, novo("span", `Clínica ${u.c.nome}`, "sub"));
    const celula = (rotulo, valor) => {
      const td = novo("td", String(valor));
      td.dataset.rotulo = rotulo;
      return td;
    };
    const situacao = novo("td");
    situacao.append(etiquetaSituacao(u));
    const lotacao = novo("td");
    lotacao.dataset.rotulo = "Lotação";
    const medida = novo("div", undefined, "medida");
    const barra = novo("div", undefined, u.livres ? "barra" : "barra lotada"); // vermelha quando não sobra lugar
    barra.setAttribute("aria-hidden", "true");
    const cheio = novo("div");
    cheio.style.width = porcento(u.lotacao);
    barra.append(cheio);
    medida.append(barra, novo("span", porcento(u.lotacao)));
    lotacao.append(medida);
    tr.append(
      th, situacao,
      celula("Pacientes", u.pacientes.length), celula("Máquinas", u.c.maquinas), lotacao,
      celula("Lugares livres", u.livres), celula("Transporte", u.transporte),
      celula("Prioridade", u.prioridade), celula("Faltaram", u.faltou),
      novo("td", "›", "ver-agenda"),
    );
    tr.lastChild.setAttribute("aria-hidden", "true");
    return tr;
  }));
}

function desenharDetalhe() {
  const u = linhas.find((x) => `#${x.c.id}` === location.hash);
  if (!u) {
    if ($("detalhe").open) $("detalhe").close();
    return;
  }
  if (!$("detalhe").open) $("detalhe").showModal();
  const { c } = u;

  $("detalhe-titulo").textContent = `${c.cidade} · Clínica ${c.nome}`;
  $("detalhe-situacao").replaceChildren(etiquetaSituacao(u));
  $("detalhe-resumo").textContent =
    `${u.pacientes.length} pacientes · ${c.maquinas} máquinas · lotação ${porcento(u.lotacao)} · ${u.livres} lugares livres`;

  // Agenda: dia × turno, com lugares ocupados e livres
  const cabeca = novo("tr");
  cabeca.append(novo("th", "Turno"), ...DIAS.map((d) => novo("th", d)));
  for (const th of cabeca.children) th.scope = "col";
  $("agenda-cabeca").replaceChildren(cabeca);
  $("agenda").replaceChildren(...TURNOS.map((hora, t) => {
    const tr = novo("tr");
    const th = novo("th", `${hora}h`);
    th.scope = "row";
    tr.append(th);
    DIAS.forEach((_, d) => {
      const g = GRUPOS[0].includes(d) ? 0 : 1;
      const livres = rede.livres[c.id][g][t];
      const td = novo("td");
      td.append(novo("strong", `${c.maquinas - livres} de ${c.maquinas}`), novo("span", livres ? `${livres} ${livres === 1 ? "livre" : "livres"}` : "cheio", livres ? "sub" : "sub cheio"));
      tr.append(td);
    });
    return tr;
  }));

  // Pacientes: só código e dados do tratamento
  const lista = [...u.pacientes].sort((a, b) => a.grupo - b.grupo || a.turno - b.turno || a.id.localeCompare(b.id));
  $("pacientes").replaceChildren(...lista.map((p) => {
    const tr = novo("tr");
    const th = novo("th", p.id);
    th.scope = "row";
    const sim = (v, texto) => novo("td", v ? texto : "—");
    tr.append(th, novo("td", diasDoGrupo(p.grupo)), novo("td", `${TURNOS[p.turno]}h`),
      sim(p.transporte, "Precisa"), sim(p.prioridade, "Sim"), sim(p.faltou, "Faltou"));
    return tr;
  }));
}

function desenharHistorico() {
  $("historico-erro").hidden = !historico?.erro;
  $("historico-erro").textContent = historico?.erro ?? "";
  const lista = historico?.planos ? linhasDoHistorico(historico, rede.clinicas) : [];
  $("historico-vazio").hidden = !historico?.planos || lista.length > 0;
  $("historico-caixa").hidden = !lista.length;
  $("historico").replaceChildren(...lista.map((l) => {
    const tr = novo("tr");
    const th = novo("th", horario(l.quando));
    th.scope = "row";
    const celula = (rotulo, valor) => {
      const td = novo("td", String(valor));
      td.dataset.rotulo = rotulo;
      return td;
    };
    const situacao = novo("td");
    situacao.dataset.rotulo = "Situação";
    situacao.append(novo("span", l.situacao, `etiqueta ${l.situacao === "Em vigor" ? "prioridade" : l.situacao === "Informada" ? "atraso" : "neutra"}`));
    tr.append(th, celula("Clínica", l.clinicas), celula("Período", l.periodo), celula("Duração", l.duracao),
      celula("Motivo", l.motivo), celula("Quem informou", l.quem),
      celula("Afetados", l.afetados ?? "—"), celula("Atrasados", l.atrasados ?? "—"), situacao);
    return tr;
  }));
}

function desenhar() {
  const hist = verHistorico();
  $("aba-clinicas").setAttribute("aria-pressed", String(!hist));
  $("aba-historico").setAttribute("aria-pressed", String(hist));
  $("painel-clinicas").hidden = hist;
  $("painel-historico").hidden = !hist;
  if (hist) return desenharHistorico();
  desenharGeral();
  desenharDetalhe();
}

// O histórico é lido do servidor a cada vez que a aba é aberta.
async function abrirHistorico() {
  historico = await dados.historico();
  desenhar();
}

let dados; // módulo dados.js

async function iniciar() {
  try {
    // Importado aqui dentro para os testes (sem navegador) conseguirem usar resumo().
    dados = await import("./dados.js");
    rede = await dados.carregarRede();
  } catch (e) {
    if (e.message) $("erro").textContent = `Não foi possível carregar a rede. Motivo: ${e.message}`;
    $("erro").hidden = false;
    return;
  }
  // Sem parada montada nesta aba, mostra o plano aprovado.
  const rel = relogio();
  const abaNova = !temCenario();
  let cenario = lerCenario(rel);
  const aprovado = await dados.planoAprovado();
  const doAprovado = abaNova && cenarioDoAprovado(rede, aprovado, rel);
  if (doAprovado) { cenario = doAprovado; salvarCenario(cenario); }
  const r = calcularTela(rede, cenario, rel, aprovado);
  linhas = resumo(rede, r, cenario.paradas);
  $("aviso-plano").hidden = !r;
  $("conteudo").hidden = false;
  window.addEventListener("hashchange", () => {
    if (verHistorico()) return abrirHistorico();
    desenhar();
  });
  // Ao fechar o painel (botão, Esc ou clique fora), tira a clínica do endereço e volta o foco para a linha dela.
  $("detalhe").addEventListener("close", () => {
    const id = location.hash.slice(1);
    if (!linhas.some((u) => u.c.id === id)) return;
    history.replaceState(null, "", location.pathname);
    desenhar();
    document.querySelector(`#linhas a[href="#${id}"]`)?.focus();
  });
  $("detalhe").addEventListener("click", (e) => { if (e.target === $("detalhe")) $("detalhe").close(); });
  $("aba-clinicas").addEventListener("click", () => { history.replaceState(null, "", location.pathname); desenhar(); });
  $("aba-historico").addEventListener("click", () => { location.hash = "historico"; });
  $("fechar").addEventListener("click", () => $("detalhe").close());
  if (verHistorico()) return abrirHistorico();
  desenhar();
}

if (typeof document !== "undefined") iniciar();
