// Funções de tela usadas em todas as páginas.
// Horas contadas a partir da segunda-feira, 0h, da semana anterior (igual ao calculo.js).
import { diaMes } from "./tempo.js";

const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const CURTOS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

// 256 vira "quinta, 16h". Com o relógio (site/js/tempo.js), vira "quinta, 24/12, 16h".
export function quando(hora, rel) {
  const data = rel ? `${diaMes(rel.dataDaHora(hora))}, ` : "";
  return `${DIAS[Math.floor(hora / 24) % 7]}, ${data}${hora % 24}h`;
}

// Para o paciente: "hoje, às 16h", "amanhã, às 6h" ou "segunda, 21/12, às 6h".
export function diaEHora(hora, rel) {
  const dias = Math.floor(hora / 24) - rel.horaDoDia(rel.hoje) / 24;
  const nome = dias === 0 ? "hoje" : dias === 1 ? "amanhã" : `${DIAS[Math.floor(hora / 24) % 7]}, ${diaMes(rel.dataDaHora(hora))}`;
  return `${nome}, às ${hora % 24}h`;
}

// "hoje, às 16h" vira "Hoje, às 16h"
export const maiuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

// 256 vira "quinta".
export const dia = (hora) => DIAS[Math.floor(hora / 24) % 7];

// 256 vira "qui".
export const diaCurto = (hora) => CURTOS[Math.floor(hora / 24) % 7];

// Desenho de cada estado. A palavra embaixo do quadrado garante que a cor não é o único sinal.
const ESTADOS = {
  feita: { nome: "feita", fundo: "#0B57A4", borda: "#0B57A4", sinal: "certo", corSinal: "#FFFFFF", corNome: "#0B57A4" },
  faltou: { nome: "faltou", fundo: "#FFFFFF", borda: "#B42318", sinal: "x", corSinal: "#B42318", corNome: "#B42318" },
  nova: { nome: "nova vaga", fundo: "#D99A00", borda: "#D99A00", corNome: "#8A5A00" }, // âmbar escuro: o claro some no branco
  semvaga: { nome: "sem vaga", fundo: "#B42318", borda: "#B42318", sinal: "x", corSinal: "#FFFFFF", corNome: "#B42318" },
  marcada: { nome: "marcada", fundo: "#FFFFFF", borda: "#A9B6C5", corNome: "#526277" },
};

const SVG = "http://www.w3.org/2000/svg";

function el(nome, atributos) {
  const e = document.createElementNS(SVG, nome);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

// Recebe [{ hora, estado }] e devolve um <svg> com as sessões em ordem.
// estado: "feita", "faltou", "nova", "semvaga" ou "marcada".
export function semana(sessoes) {
  const lista = [...sessoes].sort((a, b) => a.hora - b.hora);
  // Um quadrado de cantos arredondados por sessão; embaixo, o dia e o estado.
  const passo = 74;
  const largura = 70 + passo * Math.max(lista.length - 1, 0);
  const svg = el("svg", { width: largura, height: 72, viewBox: `0 0 ${largura} 72`, role: "img" });
  svg.style.display = "block";
  svg.style.maxWidth = "100%";

  const x = (i) => 35 + passo * i;
  const cy = 15;

  const descricao = [];
  lista.forEach((s, i) => {
    const e = ESTADOS[s.estado];
    const cx = x(i);
    svg.append(el("rect", { x: cx - 17, y: cy - 14, width: 34, height: 28, rx: 7, fill: e.fundo, stroke: e.borda, "stroke-width": 1.5 }));
    if (e.sinal === "certo") {
      svg.append(el("path", { d: `M${cx - 5.5} ${cy} L${cx - 1.5} ${cy + 4} L${cx + 5.5} ${cy - 4}`, fill: "none", stroke: e.corSinal, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    } else if (e.sinal === "x") {
      svg.append(el("path", { d: `M${cx - 4} ${cy - 4} L${cx + 4} ${cy + 4} M${cx + 4} ${cy - 4} L${cx - 4} ${cy + 4}`, stroke: e.corSinal, "stroke-width": 2, "stroke-linecap": "round" }));
    }
    const nomeDia = el("text", { x: cx, y: 46, "text-anchor": "middle", "font-size": 14, "font-weight": 500, fill: "#14233A" });
    nomeDia.textContent = diaCurto(s.hora);
    const nomeEstado = el("text", { x: cx, y: 64, "text-anchor": "middle", "font-size": 14, "font-weight": 500, fill: e.corNome });
    nomeEstado.textContent = e.nome;
    svg.append(nomeDia, nomeEstado);
    descricao.push(`${dia(s.hora)}, ${s.hora % 24}h, ${e.nome}`);
  });

  svg.setAttribute("aria-label", `Semana: ${descricao.join("; ")}`);
  return svg;
}

// 1734700000 (segundos) → "20/12 às 14:32", no fuso do navegador
export const horario = (s) =>
  new Date(s * 1000).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(", ", " às ");

// O momento de agora, para o topo das telas: "domingo, 20/12, 17:13"
export const agoraPorExtenso = () =>
  new Date().toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// Minutos (contados como as horas) viram "15h12".
export const horaMinuto = (minutos) => `${Math.floor(minutos / 60) % 24}h${String(minutos % 60).padStart(2, "0")}`;
