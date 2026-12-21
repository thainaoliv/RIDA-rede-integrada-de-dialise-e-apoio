// Tela Minha unidade (ESPECIFICACAO 4.8): quem vai chegar, vagas que a clínica oferece e informar parada.
// Os dados vêm de api/unidade.php, que só mostra a clínica da conta que entrou.
import { MOTIVOS, nomeDoMotivo, limparTexto, quandoPara } from "./cenario.js";
import { quando, horaMinuto, horario, maiuscula } from "./tela.js";
import { relogio, somarDias, erroNasDatas, DIAS_ATE_INICIO, DIAS_DE_PARADA } from "./tempo.js";
import { REGRAS, TURNOS } from "./regras.js";

const $ = (id) => document.getElementById(id);

export const NOME_DO_PEDIDO = {
  nao_veio: "Não veio",
  vaga_nao_serve: "Troca: vaga não serve mais",
  transporte: "Troca: transporte",
  horario: "Troca: horário",
  outro: "Troca: outro motivo",
};

// A frase do topo: parada no plano aprovado, parada informada que ainda vale, ou funcionando.
export function situacao(d, rel) {
  const base = `${d.clinica.cidade}, ${d.clinica.maquinas} máquinas.`;
  // A lista vem da mais recente para a mais antiga; a mais recente substitui as outras.
  const informada = d.paradas_informadas[0];
  if (d.parada) {
    // Informada depois da aprovação, com outras datas: a coordenação ainda precisa aprovar um plano novo.
    const mudanca = informada && informada.ate >= rel.hoje && informada.informada_em > (d.plano?.aprovado_em ?? Infinity)
      && (informada.de !== d.parada.de || informada.ate !== d.parada.ate);
    // Com mudança, mostra só a atual (datas e motivo novos), sem repetir o plano antigo.
    const vale = mudanca ? informada : d.parada;
    const motivo = (vale.motivo === "outro" && vale.motivo_texto ? vale.motivo_texto : MOTIVOS[vale.motivo] ?? "").toLowerCase();
    return { parada: true, texto: `${base} Interrupção ${quandoPara(vale, rel)}${mudanca ? "" : " no plano aprovado"}. Motivo: ${motivo}.`
      + (mudanca ? " Mudança informada à coordenação, que ainda vai aprovar o plano novo." : "") };
  }
  if (informada && informada.ate >= rel.hoje) return { parada: true, texto: `${base} Interrupção informada à coordenação, ${quandoPara(informada, rel)}.` };
  return { parada: false, texto: `${base} Funcionando.` };
}

// "Não veio" só depois do horário da sessão.
export const jaPassou = (chegada, rel) => chegada.hora <= rel.hora;

// ---------- Tela ----------

const rel = relogio();
let dados = null;
let datas = { de: rel.hoje, ate: somarDias(rel.hoje, 2) };
let emTroca = null; // paciente do pedido de troca

function novo(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

function botao(texto, classe, aoClicar) {
  const b = novo("button", texto, classe);
  b.type = "button";
  b.addEventListener("click", aoClicar);
  return b;
}

function mostrarStatus(id, texto, falhou = false) {
  $(id).textContent = texto;
  $(id).className = `status${falhou ? " falhou" : ""}`;
  $(id).hidden = !texto;
}

// Manda uma ação ao servidor. Ele devolve os dados da tela já atualizados.
async function enviar(corpo) {
  try {
    const resposta = await fetch("api/unidade.php", {
      method: corpo ? "POST" : "GET",
      headers: corpo ? { "Content-Type": "application/json" } : {},
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const d = await resposta.json();
    if (!resposta.ok) return { erro: d.erro === "banco" ? d.motivo ?? "O banco não respondeu. Tente de novo." : d.erro };
    return { dados: d };
  } catch {
    return { erro: "Não foi possível falar com o servidor. Tente de novo." };
  }
}

function desenharChegadas() {
  const plano = dados.plano;
  const chegadas = plano?.chegadas ?? [];
  $("chegadas-caixa").hidden = !chegadas.length;
  if (!plano) {
    $("chegadas-titulo").textContent = "Nenhum paciente vai chegar";
    $("chegadas-sub").textContent = "A coordenação ainda não aprovou um plano.";
  } else {
    const n = chegadas.length;
    $("chegadas-titulo").textContent = n === 0 ? "Nenhum paciente vai chegar" : n === 1 ? "1 paciente vai chegar" : `${n} pacientes vão chegar`;
    const origens = [...new Set(chegadas.map((c) => `clínica ${c.origem.nome}, ${c.origem.cidade}`))];
    $("chegadas-sub").textContent = (n ? `Da ${origens.join(" e da ")}. ` : "")
      + `Plano aprovado pela coordenação em ${horario(plano.aprovado_em)}.`;
  }

  $("chegadas").replaceChildren(...chegadas.map((c) => {
    const tr = novo("tr");
    tr.dataset.pid = c.paciente;
    const acao = novo("td", undefined, "acao");
    if (c.pedido?.situacao === "aguardando") {
      acao.append(novo("span", `${NOME_DO_PEDIDO[c.pedido.motivo]}: pedido enviado`, "etiqueta prioridade"));
    } else {
      const caixa = novo("div", undefined, "acoes");
      if (jaPassou(c, rel)) {
        const naoVeio = botao("Não veio", "botao", () => pedir({ acao: "nao_veio", paciente: c.paciente }));
        naoVeio.setAttribute("aria-label", `Paciente ${c.paciente} não veio`);
        caixa.append(naoVeio);
      }
      const troca = botao("Pedir troca", "botao", () => abrirTroca(c));
      troca.setAttribute("aria-label", `Pedir troca da vaga do paciente ${c.paciente}`);
      caixa.append(troca);
      acao.append(caixa);
      if (c.pedido?.situacao === "atendido") acao.append(novo("span", `${NOME_DO_PEDIDO[c.pedido.motivo]}: atendido`, "apoio pequeno"));
    }
    const transporte = novo("td", c.transporte ? "Sim" : "Não");
    const prioridade = novo("td");
    prioridade.append(c.prioridade ? novo("span", "Prioridade", "etiqueta prioridade") : novo("span", "Não", "apoio"));
    tr.append(
      novo("th", c.paciente),
      novo("td", quando(c.hora, rel)),
      novo("td", horaMinuto(c.hora * 60 - REGRAS.chegarAntesMin)),
      transporte, prioridade, acao,
    );
    // Rótulos para o celular, onde a linha vira cartão
    ["Sessão", "Chegada", "Transporte", "Prioridade"].forEach((rotulo, i) => { tr.children[i + 1].dataset.rotulo = rotulo; });
    tr.firstChild.textContent = `Paciente ${c.paciente}`;
    tr.firstChild.scope = "row";
    tr.firstChild.tabIndex = -1; // recebe o foco depois de um pedido
    return tr;
  }));
}

async function pedir(corpo) {
  mostrarStatus("chegadas-status", "Enviando…");
  const r = await enviar(corpo);
  if (r.erro) return mostrarStatus("chegadas-status", `✕ ${r.erro}`, true);
  dados = r.dados;
  desenharChegadas();
  mostrarStatus("chegadas-status", `✓ ${corpo.acao === "nao_veio" ? "\"Não veio\"" : "Pedido de troca"} do paciente ${corpo.paciente} enviado à coordenação.`);
  document.querySelector(`[data-pid="${corpo.paciente}"] th`)?.focus();
}

function abrirTroca(c) {
  emTroca = c;
  $("troca-titulo").textContent = `Pedir troca da vaga do paciente ${c.paciente}`;
  $("troca-motivo").value = "";
  $("troca-confirmar").disabled = true;
  $("troca").showModal();
}

function fecharTroca() {
  const motivo = $("troca-motivo").value;
  if ($("troca").returnValue === "pedir" && emTroca && motivo) pedir({ acao: "troca", paciente: emTroca.paciente, motivo });
  $("troca").returnValue = "";
  emTroca = null;
}

const DIAS_DO_GRUPO = ["Seg, qua e sex", "Ter, qui e sáb"];
const dia = (hora) => quando(hora, rel).replace(/, \d+h$/, ""); // "segunda, 21/12"

// Reservas de um turno agrupadas por dia: ["segunda, 21/12: paciente 099", "quarta, 23/12: pacientes 169 e 170"].
export function reservasPorDia(reservas, dia) {
  const porHora = new Map();
  for (const r of [...reservas].sort((a, b) => a.hora - b.hora)) porHora.set(r.hora, [...(porHora.get(r.hora) ?? []), r.paciente]);
  return [...porHora].map(([hora, ps]) => `${dia(hora)}: ${ps.length === 1 ? "paciente" : "pacientes"} ${ps.join(ps.length === 2 ? " e " : ", ")}`);
}

// Uma linha por dias e turno: lugares livres, quem a parada já reservou e quanto oferecer.
function desenharVagas() {
  const { livres, maximo, pacientes, reservas } = dados.vagas;
  const maquinas = dados.clinica.maquinas;
  const linhas = [];
  for (const g of [0, 1]) {
    TURNOS.forEach((h, t) => {
      const tr = novo("tr");
      const th = novo("th", `${DIAS_DO_GRUPO[g]} · ${h}h`);
      th.scope = "row";
      const livresTd = novo("td");
      livresTd.dataset.rotulo = "Lugares livres";
      livresTd.append(novo("span", `${maximo[g][t]} de ${maquinas} máquinas`),
        novo("span", `${pacientes[g][t]} são dos pacientes da clínica`, "sub"));
      const reservaTd = novo("td");
      reservaTd.dataset.rotulo = "Reservados pela interrupção";
      const porDia = reservasPorDia(reservas[g][t], dia);
      if (!porDia.length) reservaTd.append(novo("span", "Nenhum", "apoio"));
      else {
        const caixa = novo("span");
        porDia.forEach((linha, i) => caixa.append(...(i ? [document.createElement("br")] : []), linha));
        reservaTd.append(caixa);
      }
      const oferecer = novo("td");
      oferecer.dataset.rotulo = "Oferecer";
      const input = novo("input");
      input.type = "number";
      input.inputMode = "numeric";
      input.id = `vaga-${g}-${t}`;
      input.value = livres[g][t];
      input.setAttribute("aria-label", `Oferecer em ${DIAS_DO_GRUPO[g].toLowerCase()} às ${h}h`);
      oferecer.append(input);
      tr.append(th, livresTd, reservaTd, oferecer);
      linhas.push(tr);
    });
  }
  $("vagas").replaceChildren(...linhas);
}

// O que está errado nas vagas digitadas, com a explicação; null se estiver tudo certo.
export function erroNasVagas(livres, vagas, dia) {
  for (const g of [0, 1]) {
    for (const t of [0, 1, 2]) {
      const n = livres[g][t];
      const turno = `${DIAS_DO_GRUPO[g]} às ${TURNOS[t]}h`;
      if (!Number.isInteger(n) || n < 0) return { g, t, texto: `${turno}: escreva um número inteiro, 0 ou mais.` };
      if (n > vagas.maximo[g][t]) {
        return { g, t, texto: `${turno}: o máximo é ${vagas.maximo[g][t]}. As outras ${vagas.pacientes[g][t]} máquinas atendem os pacientes da própria clínica.` };
      }
      if (n < vagas.minimo[g][t]) {
        const min = vagas.minimo[g][t];
        const porDia = reservasPorDia(vagas.reservas[g][t], dia);
        return { g, t, texto: `${turno}: a interrupção já reservou ${min} ${min === 1 ? "lugar" : "lugares"} ${porDia.length > 1 ? "por dia " : ""}(${porDia.join("; ")}). Para oferecer menos de ${min}, peça a troca à coordenação.` };
      }
    }
  }
  return null;
}

async function salvarVagas(evento) {
  evento.preventDefault();
  const livres = [0, 1].map((g) => TURNOS.map((_, t) => Number($(`vaga-${g}-${t}`).value === "" ? NaN : $(`vaga-${g}-${t}`).value)));
  for (const input of $("vagas").querySelectorAll("input")) input.removeAttribute("aria-invalid");
  const erro = erroNasVagas(livres, dados.vagas, dia);
  if (erro) {
    const input = $(`vaga-${erro.g}-${erro.t}`);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", "vagas-status");
    mostrarStatus("vagas-status", `✕ ${erro.texto}`, true);
    input.focus();
    return;
  }
  $("salvar-vagas").disabled = true;
  mostrarStatus("vagas-status", "Salvando…");
  const r = await enviar({ acao: "vagas", livres });
  $("salvar-vagas").disabled = false;
  if (r.erro) return mostrarStatus("vagas-status", `✕ ${r.erro}`, true);
  dados = r.dados;
  desenharVagas();
  mostrarStatus("vagas-status", "✓ Vagas salvas. O próximo plano da coordenação usa estes números.");
}

function desenharDatas() {
  $("de").min = rel.hoje;
  $("de").max = somarDias(rel.hoje, DIAS_ATE_INICIO);
  $("ate").min = datas.de;
  $("ate").max = somarDias(datas.de, DIAS_DE_PARADA - 1);
  $("de").value = datas.de;
  $("ate").value = datas.ate;
  $("so-hoje").setAttribute("aria-pressed", String(datas.de === rel.hoje && datas.ate === rel.hoje));
  $("motivo-outro").hidden = $("motivo").value !== "outro";
}

function desenharInformadas() {
  const lista = dados.paradas_informadas;
  $("informadas-caixa").hidden = !lista.length;
  $("informadas").replaceChildren(...lista.map((p, n) =>
    novo("li", `${maiuscula(quandoPara(p, rel) || "sem datas")}: ${nomeDoMotivo(p.motivo, p.motivo_texto)}. Informada em ${horario(p.informada_em)}.${n > 0 ? " Substituída pela mais recente." : ""}`, n > 0 ? "apoio" : undefined)));
}

async function informarParada(evento) {
  evento.preventDefault();
  const motivo = $("motivo").value;
  const texto = limparTexto($("motivo-texto").value);
  const erro = erroNasDatas(datas.de, datas.ate, rel)
    || (!motivo ? "Escolha o motivo da interrupção." : "")
    || (motivo === "outro" && texto.length < 3 ? "Escreva o motivo da interrupção." : "");
  if (erro) return mostrarStatus("parada-status", `✕ ${erro}`, true);
  $("informar").disabled = true;
  mostrarStatus("parada-status", "Enviando…");
  const r = await enviar({ acao: "parada", de: datas.de, ate: datas.ate, motivo, motivo_texto: motivo === "outro" ? texto : null });
  $("informar").disabled = false;
  if (r.erro) return mostrarStatus("parada-status", `✕ ${r.erro}`, true);
  dados = r.dados;
  desenhar();
  mostrarStatus("parada-status", `✓ Interrupção informada ${quandoPara(datas, rel)}. A coordenação foi avisada e decide o plano.`);
}

function desenhar() {
  const s = situacao(dados, rel);
  $("situacao").textContent = s.texto;
  $("situacao").className = `situacao-unidade${s.parada ? " parada" : ""}`;
  desenharChegadas();
  desenharVagas();
  desenharDatas();
  desenharInformadas();
  $("carregando").hidden = true;
  $("conteudo").hidden = false;
}

async function iniciar() {
  const { semBanco } = await import("./dados.js");
  if (semBanco()) {
    $("carregando").hidden = true;
    $("erro").textContent = "Modo sem banco: a tela Minha unidade precisa do banco para mostrar o plano aprovado e salvar.";
    $("erro").hidden = false;
    return;
  }
  for (const [valor, nome] of Object.entries(MOTIVOS)) $("motivo").append(new Option(nome, valor));
  $("motivo").addEventListener("change", desenharDatas);
  $("de").addEventListener("change", () => {
    const de = $("de").value;
    if (de) datas = { de, ate: datas.ate < de || datas.ate > somarDias(de, DIAS_DE_PARADA - 1) ? de : datas.ate };
    desenharDatas();
  });
  $("ate").addEventListener("change", () => {
    if ($("ate").value) datas = { ...datas, ate: $("ate").value };
    desenharDatas();
  });
  $("so-hoje").addEventListener("click", () => { datas = { de: rel.hoje, ate: rel.hoje }; desenharDatas(); });
  $("vagas-form").addEventListener("submit", salvarVagas);
  $("parada-form").addEventListener("submit", informarParada);
  $("troca-motivo").addEventListener("change", () => { $("troca-confirmar").disabled = !$("troca-motivo").value; });
  $("troca").addEventListener("close", fecharTroca);

  const r = await enviar();
  if (r.erro) {
    $("carregando").hidden = true;
    $("erro").textContent = `Não foi possível abrir a unidade. Motivo: ${r.erro}`;
    $("erro").hidden = false;
    return;
  }
  dados = r.dados;
  // O formulário abre com as datas da interrupção que vale agora (a mais recente), se ainda não acabou.
  const atual = dados.paradas_informadas[0];
  if (atual && atual.ate >= rel.hoje) datas = { de: atual.de < rel.hoje ? rel.hoje : atual.de, ate: atual.ate };
  desenhar();
}

if (typeof document !== "undefined") iniciar();
