// Tela Rede (ESPECIFICACAO 4.2): a coordenação marca as clínicas paradas e vê o plano sugerido.
import { criarMapa } from "./mapa.js";
import { AGORA, vazio, lerCenario, salvarCenario, calcular, descrever } from "./cenario.js";
import { quando } from "./tela.js";

const $ = (id) => document.getElementById(id);
const pessoas = (n) => (n === 1 ? "1 paciente" : `${n} pacientes`);

let rede;
let mapa;
let cenario = lerCenario();

// Toda mudança de parada ou duração desfaz o turno extra e as trocas, porque o plano muda inteiro.
function mudar(novo) {
  cenario = { ...cenario, extra: false, trocas: {}, ...novo };
  salvarCenario(cenario);
  desenhar();
}

function alternarClinica(id) {
  const paradas = cenario.paradas.includes(id) ? cenario.paradas.filter((x) => x !== id) : [...cenario.paradas, id];
  mudar({ paradas });
}

function desenharControles() {
  for (const b of $("clinicas").children) {
    const parada = cenario.paradas.includes(b.dataset.id);
    b.setAttribute("aria-pressed", String(parada));
    b.firstChild.textContent = parada ? "✕ " : "";
  }
  for (const b of document.querySelectorAll("[data-duracao]")) {
    b.setAttribute("aria-pressed", String(b.dataset.duracao === cenario.duracao));
  }
}

function desenharPlano(r) {
  $("nada").hidden = Boolean(r);
  $("plano").hidden = !r;
  if (!r) return;

  const m = r.medida;
  $("cenario").textContent = descrever(rede, cenario);
  $("n-afetados").textContent = m.afetados;
  $("n-prazo").textContent = m.afetados - m.atrasados;
  $("n-atrasados").textContent = m.atrasados - m.semVaga; // medir conta quem ficou sem vaga como atrasado
  $("n-semvaga").textContent = m.semVaga;
  $("linha-atrasados").className = m.atrasados - m.semVaga ? "ruim" : "";
  $("linha-semvaga").className = m.semVaga ? "ruim" : "";

  $("alerta-semvaga").hidden = !m.semVaga;
  $("alerta-semvaga").textContent = `✕ ${pessoas(m.semVaga)} sem vaga. Veja quem são na tela Pacientes.`;

  // Turno extra: só aparece se deixa menos gente atrasada.
  $("extra").hidden = !r.extra;
  if (r.extra) {
    const c = r.porId[r.extra.clinica];
    const hoje = Math.floor(r.extra.hora / 24) === Math.floor(AGORA / 24);
    $("extra-titulo").textContent = `Turno extra em ${c.cidade}`;
    $("extra-texto").textContent =
      `${r.extra.extra.length} vagas ${hoje ? `hoje, às ${r.extra.hora % 24}h` : quando(r.extra.hora)}, na clínica ${c.nome}. ` +
      `Atrasados caem de ${r.semExtra.atrasados} para ${r.extra.medida.atrasados}.` +
      (r.usarExtra ? " Incluído no plano." : "");
    $("extra-botao").textContent = r.usarExtra ? "Tirar do plano" : "Incluir no plano";
  }

  // Para onde vão: da cidade que mais recebe para a que menos recebe
  const lista = $("destinos");
  lista.replaceChildren();
  const ordem = Object.entries(r.recebem).sort((a, b) => b[1] - a[1]);
  for (const [id, n] of ordem) {
    const li = document.createElement("li");
    const nome = document.createElement("span");
    nome.textContent = `Clínica ${r.porId[id].nome}`;
    const cidade = document.createElement("strong");
    cidade.textContent = r.porId[id].cidade;
    const esquerda = document.createElement("div");
    esquerda.append(cidade, document.createElement("br"), nome);
    const qtd = document.createElement("strong");
    qtd.textContent = pessoas(n);
    li.append(esquerda, qtd);
    lista.append(li);
  }
}

function desenhar() {
  desenharControles();
  const r = calcular(rede, cenario);
  mapa.mostrar({ paradas: cenario.paradas, recebem: r ? r.recebem : {} });
  desenharPlano(r);
}

async function iniciar() {
  try {
    const resposta = await fetch("dados/rede.json");
    if (!resposta.ok) throw new Error(resposta.status);
    rede = await resposta.json();
  } catch {
    $("erro").hidden = false;
    return;
  }

  // Um botão por clínica, na lista acima do mapa
  for (const c of rede.clinicas) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "alternar clinica-btn";
    b.dataset.id = c.id;
    b.append(document.createTextNode(""), `${c.cidade} (${c.nome})`);
    b.addEventListener("click", () => alternarClinica(c.id));
    $("clinicas").append(b);
  }
  for (const b of document.querySelectorAll("[data-duracao]")) {
    b.addEventListener("click", () => mudar({ duracao: b.dataset.duracao }));
  }
  $("exemplo").addEventListener("click", () => mudar({ ...vazio(), paradas: ["ipe"], duracao: "tres" }));
  $("recomecar").addEventListener("click", () => mudar(vazio()));
  $("extra-botao").addEventListener("click", () => {
    cenario = { ...cenario, extra: !cenario.extra, trocas: {} };
    salvarCenario(cenario);
    desenhar();
  });

  mapa = criarMapa($("mapa"), rede.clinicas, alternarClinica);
  desenhar();
}

iniciar();
