// Tela Unidades: números de cada clínica da rede e o detalhe de uma clínica.
// Os números vêm do banco (ou de rede.json no modo sem banco); a situação (parada ou recebe) vem do plano montado na Rede.
import { lerCenario, salvarCenario, calcularTela, temCenario, cenarioDoAprovado } from "./cenario.js";
import { relogio } from "./tempo.js";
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

// ---------- Tela ----------

const $ = (id) => document.getElementById(id);
const porcento = (x) => `${Math.round(x * 100)}%`;
let rede;
let linhas;

function novo(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

function etiquetaSituacao(u) {
  if (u.parada) return novo("span", "✕ Parada", "etiqueta atraso");
  if (u.recebe) return novo("span", `Recebe ${u.recebe} ${u.recebe === 1 ? "paciente" : "pacientes"}`, "etiqueta prioridade");
  return novo("span", "Funcionando", "etiqueta ok");
}

function desenharGeral() {
  const total = linhas.reduce((t, u) => ({ p: t.p + u.pacientes.length, m: t.m + u.c.maquinas, l: t.l + u.lugares, v: t.v + u.livres }), { p: 0, m: 0, l: 0, v: 0 });
  $("total").textContent = `${linhas.length} clínicas · ${total.p} pacientes · ${total.m} máquinas · lotação ${porcento((total.l - total.v) / total.l)} · ${total.v} lugares livres`;

  $("linhas").replaceChildren(...linhas.map((u) => {
    const tr = novo("tr", undefined, location.hash === `#${u.c.id}` ? "escolhida" : "");
    const th = novo("th");
    th.scope = "row";
    const link = novo("a", u.c.cidade);
    link.href = `#${u.c.id}`;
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
    const barra = novo("div", undefined, "barra");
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
    );
    return tr;
  }));
}

function desenharDetalhe() {
  const u = linhas.find((x) => `#${x.c.id}` === location.hash);
  $("detalhe").hidden = !u;
  if (!u) return;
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

function desenhar() {
  desenharGeral();
  desenharDetalhe();
}

async function iniciar() {
  let dados;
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
    desenhar();
    if (location.hash) $("detalhe").scrollIntoView({ block: "start" });
  });
  $("fechar").addEventListener("click", () => { history.replaceState(null, "", location.pathname); desenhar(); });
  desenhar();
}

if (typeof document !== "undefined") iniciar();
