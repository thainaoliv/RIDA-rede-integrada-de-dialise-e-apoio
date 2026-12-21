// Tela Avisos (ESPECIFICACAO 4.4), só da coordenação.
// A IA só lê o texto (api/aviso.php). Quem encontra as clínicas e conta as sessões é este arquivo.
import { vazio, salvarCenario, paradasPendentes, cenarioDaInformada, quandoPara, nomeDoMotivo } from "./cenario.js";
import { quando, horario, maiuscula } from "./tela.js";
import { relogio, lerData, somarDias, diaMes, erroNasDatas } from "./tempo.js";
import { TURNOS, GRUPOS } from "./regras.js";

export const DURACAO_SESSAO = 4; // horas
const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

export const NOME_DO_RISCO = {
  agua: "Falta de água",
  energia: "Falta de energia",
  chuva: "Chuva forte",
  estrada: "Estrada interditada",
  nenhum: "Sem risco",
};
// O motivo da parada que "Preparar plano" leva para a Rede.
const MOTIVO_DO_RISCO = { agua: "agua", energia: "energia", chuva: "chuva_estrada", estrada: "chuva_estrada" };

// "quinta" → a próxima quinta a partir de `data` (a própria `data`, se for quinta). Datas como "2026-12-24".
export function proximoDia(dia, data) {
  const semana = (lerData(data).getDay() + 6) % 7; // getDay: domingo = 0; aqui, segunda = 0
  return somarDias(data, (DIAS.indexOf(dia) - semana + 7) % 7);
}

// Os avisos dizem só o dia da semana ("nesta quinta"). Vale o próximo dia com esse nome, a contar de hoje.
// Devolve { inicio, fim } em horas do cálculo, as datas de e ate e semFim, ou null se o aviso não tem risco.
// Sem previsão de fim, conta até o fim do dia em que começa.
export function periodoDoAviso(leitura, rel = relogio()) {
  if (!leitura || leitura.risco === "nenhum" || !leitura.inicio) return null;
  const de = proximoDia(leitura.inicio.dia, rel.hoje);
  const inicio = rel.horaDoDia(de) + leitura.inicio.hora;
  if (!leitura.fim) return { inicio, fim: rel.horaDoDia(de) + 24, de, ate: de, semFim: true };
  let ate = proximoDia(leitura.fim.dia, de);
  let fim = rel.horaDoDia(ate) + leitura.fim.hora;
  if (fim <= inicio) { // "quinta, 20h às 6h": o fim é na semana seguinte
    ate = somarDias(ate, 7);
    fim += 7 * 24;
  }
  // Termina à 0h: o último dia da parada é o anterior.
  const ultimo = leitura.fim.hora === 0 && ate > de ? somarDias(ate, -1) : ate;
  return { inicio, fim, de, ate: ultimo, semFim: false };
}

// Sessões que podem ser afetadas: clínicas das cidades do aviso, sessões de 4 horas com qualquer parte
// dentro do período. As que começaram antes de agora já foram feitas e ficam de fora.
// Devolve { total, clinicas: [{ id, nome, cidade, total, horarios: [{ hora, pacientes }] }] }.
export function sessoesNoAviso(rede, leitura, rel = relogio()) {
  const p = periodoDoAviso(leitura, rel);
  const clinicas = rede.clinicas.filter((c) => leitura?.cidades?.includes(c.cidade));
  const resultado = clinicas.map((c) => ({ id: c.id, nome: c.nome, cidade: c.cidade, total: 0, horarios: [] }));
  if (!p) return { total: 0, clinicas: resultado };
  for (const c of resultado) {
    for (let dia = rel.horaDoDia(p.de); dia < p.fim; dia += 24) {
      const semana = (dia / 24) % 7; // a base é uma segunda-feira
      const grupo = GRUPOS.findIndex((g) => g.includes(semana));
      if (grupo < 0) continue; // domingo
      TURNOS.forEach((t, turno) => {
        const hora = dia + t;
        if (hora < rel.hora || hora >= p.fim || hora + DURACAO_SESSAO <= p.inicio) return;
        const pacientes = rede.pacientes.filter((x) => x.clinica === c.id && x.grupo === grupo && x.turno === turno).length;
        if (!pacientes) return;
        c.horarios.push({ hora, pacientes });
        c.total += pacientes;
      });
    }
  }
  return { total: resultado.reduce((s, c) => s + c.total, 0), clinicas: resultado };
}

// Texto do aviso em pedaços, com os trechos que a IA usou marcados (cada um na primeira vez que aparece).
export function partesDoTexto(texto, trechos = []) {
  const achados = [];
  for (const t of trechos) {
    if (!t) continue;
    let i = texto.indexOf(t);
    while (i >= 0 && achados.some((a) => i < a.fim && i + t.length > a.inicio)) i = texto.indexOf(t, i + 1);
    if (i >= 0) achados.push({ inicio: i, fim: i + t.length });
  }
  achados.sort((a, b) => a.inicio - b.inicio);
  const partes = [];
  let pos = 0;
  for (const a of achados) {
    if (a.inicio > pos) partes.push({ texto: texto.slice(pos, a.inicio), marcado: false });
    partes.push({ texto: texto.slice(a.inicio, a.fim), marcado: true });
    pos = a.fim;
  }
  if (pos < texto.length) partes.push({ texto: texto.slice(pos), marcado: false });
  return partes;
}

// "Preparar plano": as clínicas das cidades viram a parada da Rede, com as datas e o motivo do aviso.
// Devolve { cenario } ou { erro } quando as datas não cabem nas regras da Rede.
export function cenarioDoAviso(rede, leitura, rel = relogio()) {
  const p = periodoDoAviso(leitura, rel);
  if (!p) return { erro: "Este aviso não traz risco para as sessões." };
  if (p.fim <= rel.hora) return { erro: "O período deste aviso já passou." };
  const de = p.de < rel.hoje ? rel.hoje : p.de;
  const erro = erroNasDatas(de, p.ate, rel);
  if (erro) return { erro: `${erro} O aviso começa em ${diaMes(p.de)}.` };
  const paradas = rede.clinicas.filter((c) => leitura.cidades.includes(c.cidade)).map((c) => c.id);
  return { cenario: { ...vazio(rel), paradas, de, ate: p.ate, motivo: MOTIVO_DO_RISCO[leitura.risco] } };
}

// "quinta, 24/12, 8h" (ou 13h30 para 13,5)
export function momento(hora, rel) {
  const inteira = Math.floor(hora);
  const minutos = Math.round((hora - inteira) * 60);
  const texto = quando(inteira, rel);
  return minutos ? `${texto}${String(minutos).padStart(2, "0")}` : texto;
}

// ---------- Tela ----------

const $ = (id) => document.getElementById(id);
const rel = typeof document !== "undefined" ? relogio() : null;
let dados; // módulo dados.js
let rede;
let avisos = [];     // os que chegaram, sem os descartados
let informadas = []; // paradas informadas pelas clínicas que ainda pedem plano
let restantes = 0;
let escolhido = null; // { tipo: "aviso" | "informada", id }
const leituras = new Map(); // id → resposta de api/aviso.php (ou { erro })

function elemento(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

function botao(texto, classe, aoTocar) {
  const b = elemento("button", texto, `botao${classe ? ` ${classe}` : ""}`);
  b.type = "button";
  b.addEventListener("click", aoTocar);
  return b;
}

async function api(corpo) {
  try {
    const r = await fetch("api/avisos.php", corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : {});
    const d = await r.json();
    if (!r.ok) return { erro: d.erro === "banco" ? d.motivo ?? "O banco não respondeu. Tente de novo." : d.erro };
    return d;
  } catch {
    return { erro: "Não foi possível falar com o servidor. Tente de novo." };
  }
}

function guardar(d) {
  avisos = d.avisos;
  restantes = d.restantes;
  $("receber").disabled = restantes === 0;
  $("restantes").textContent = restantes ? `${restantes} de 12 avisos ainda vão chegar.` : "Todos os 12 avisos de exemplo já chegaram.";
}

function desenharLista() {
  const itens = [
    ...informadas.map((i) => ({ tipo: "informada", id: String(i.id), titulo: `Interrupção na clínica ${i.nome}`, sub: `${i.cidade} · Informado pela clínica`, marca: true })),
    ...avisos.map((a) => {
      const l = leituras.get(a.id)?.leitura;
      return { tipo: "aviso", id: a.id, titulo: l ? NOME_DO_RISCO[l.risco] : a.origem, sub: `${l?.cidades.join(", ") || a.origem} · ${horario(a.recebido_em)}` };
    }),
  ];
  $("vazio").hidden = itens.length > 0;
  $("caixa").hidden = !itens.length;
  $("lista").replaceChildren(...itens.map((it) => {
    const b = elemento("button", undefined, "item");
    b.type = "button";
    if (escolhido?.tipo === it.tipo && escolhido.id === it.id) b.setAttribute("aria-current", "true");
    b.append(elemento("strong", it.titulo), elemento("span", it.sub, `pequeno apoio${it.marca ? " clinica" : ""}`));
    b.addEventListener("click", () => escolher(it));
    const li = elemento("li");
    li.append(b);
    return li;
  }));
}

function escolher(it) {
  escolhido = { tipo: it.tipo, id: it.id };
  desenharLista();
  desenharDetalhe();
  if (it.tipo === "aviso" && !leituras.has(it.id)) ler(it.id);
  if (matchMedia("(max-width: 700px)").matches) $("detalhe").scrollIntoView({ block: "start" });
}

async function ler(id) {
  let resposta;
  try {
    const r = await fetch(`api/aviso.php?id=${encodeURIComponent(id)}`);
    const d = await r.json();
    resposta = r.ok ? d : { erro: d.erro === "banco" ? d.motivo ?? "O banco não respondeu." : d.erro };
  } catch {
    resposta = { erro: "Não foi possível falar com o servidor. Tente de novo." };
  }
  leituras.set(id, resposta);
  desenharLista();
  if (escolhido?.id === id) desenharDetalhe();
}

function campo(rotulo, valor) {
  const d = elemento("div", undefined, "campo");
  d.append(elemento("span", rotulo, "pequeno apoio"), elemento("strong", valor));
  return d;
}

function preparar(cenario, quem) {
  salvarCenario(cenario);
  location.href = "rede.html";
  $("status").textContent = `Abrindo a Rede com ${quem} marcada...`;
}

function desenharDetalhe() {
  const caixa = $("detalhe");
  if (!escolhido) {
    caixa.replaceChildren(elemento("p", "Escolha um aviso na lista.", "apoio"));
    return;
  }
  if (escolhido.tipo === "informada") return desenharInformada(caixa, informadas.find((i) => String(i.id) === escolhido.id));
  const aviso = avisos.find((a) => a.id === escolhido.id);
  const r = leituras.get(aviso.id);
  const partes = [];

  const origem = elemento("p", `${aviso.origem} · chegou em ${horario(aviso.recebido_em)}`, "pequeno apoio");
  const texto = elemento("p", undefined, "texto-aviso");
  for (const p of partesDoTexto(aviso.texto, r?.leitura?.trechos)) texto.append(p.marcado ? elemento("mark", p.texto) : p.texto);
  partes.push(elemento("div"));
  partes[0].append(origem, texto);

  if (!r) {
    partes.push(elemento("p", "Lendo o aviso com a IA...", "apoio"));
  } else if (r.erro) {
    partes.push(elemento("p", r.erro, "atencao"));
    partes.push(acoes(null, aviso));
  } else {
    const l = r.leitura;
    const p = periodoDoAviso(l, rel);
    const lido = elemento("div");
    lido.append(elemento("p", r.fonte === "gravada"
      ? `Leitura gravada, feita antes pela mesma IA. ${r.motivo} Confira antes de usar.`
      : "Lido pela IA. Os trechos marcados são os que ela usou. Confira antes de usar.", "pequeno apoio"));
    const campos = elemento("div", undefined, "campos");
    campos.append(
      campo("Risco", NOME_DO_RISCO[l.risco]),
      campo(l.cidades.length > 1 ? "Cidades" : "Cidade", l.cidades.join(", ") || "Nenhuma"),
      campo("Início", p ? momento(p.inicio, rel) : "—"),
      campo("Fim", p ? (p.semFim ? "Sem previsão" : momento(p.fim, rel)) : "—"),
    );
    lido.append(campos);
    partes.push(lido, afetadas(l, p), acoes(l, aviso));
  }
  caixa.replaceChildren(...partes);
}

// O que o sistema calculou: clínicas da cidade e sessões no horário.
function afetadas(l, p) {
  const bloco = elemento("div", undefined, "afetadas");
  if (!p) {
    bloco.append(elemento("h2", "Nenhuma sessão em risco"), elemento("p", "Este aviso não traz interrupção para as clínicas.", "apoio"));
    return bloco;
  }
  const s = sessoesNoAviso(rede, l, rel);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const estrada = l.risco === "estrada";
  bloco.append(elemento("h2", estrada
    ? `Acesso difícil a ${plural(s.clinicas.length, "clínica", "clínicas")}`
    : s.total ? `${plural(s.total, "sessão pode ser afetada", "sessões podem ser afetadas")}` : "Nenhuma sessão no período do aviso"));
  const ul = elemento("ul", undefined, "clinicas-afetadas");
  for (const c of s.clinicas) {
    const li = elemento("li");
    li.append(elemento("strong", `Clínica ${c.nome}, ${c.cidade}: `),
      c.total ? `${plural(c.total, "sessão", "sessões")} no horário do aviso` : "nenhuma sessão no horário do aviso");
    if (c.horarios.length) li.append(elemento("span", c.horarios.map((h) => `${quando(h.hora, rel)}: ${plural(h.pacientes, "paciente", "pacientes")}`).join(" · "), "pequeno apoio horarios"));
    ul.append(li);
  }
  bloco.append(ul, elemento("p", (estrada
    ? "As clínicas não pararam: os pacientes podem ter dificuldade para chegar. "
    : "") + "Contado pelo cadastro de cada clínica. Sessões que começaram antes de agora já foram feitas e ficam de fora. Quem decide é a equipe.", "pequeno apoio"));
  return bloco;
}

function acoes(l, aviso) {
  const caixa = elemento("div", undefined, "acoes");
  const motivo = elemento("p", "", "pequeno apoio");
  if (l && l.risco !== "nenhum") {
    const c = cenarioDoAviso(rede, l, rel);
    const b = botao("Preparar plano", "principal", () => preparar(c.cenario, l.cidades.length > 1 ? "as clínicas das cidades do aviso" : "a clínica do aviso"));
    b.disabled = Boolean(c.erro);
    if (c.erro) motivo.textContent = `Ainda não dá para preparar o plano: ${c.erro.charAt(0).toLowerCase()}${c.erro.slice(1)}`;
    caixa.append(b);
  }
  caixa.append(botao("Descartar aviso", "", () => descartar(aviso)));
  const tudo = elemento("div");
  tudo.append(caixa, motivo);
  return tudo;
}

async function descartar(aviso) {
  const d = await api({ acao: "descartar", aviso: aviso.id });
  if (d.erro) return void ($("status").textContent = d.erro);
  guardar(d);
  escolhido = null;
  desenharLista();
  desenharDetalhe();
  $("status").textContent = "Aviso descartado.";
}

function desenharInformada(caixa, i) {
  const topo = elemento("div");
  topo.append(elemento("p", `Informado pela clínica · ${horario(i.informada_em)}`, "pequeno apoio"),
    elemento("p", `A clínica ${i.nome}, de ${i.cidade}, informou uma interrupção ${quandoPara(i, rel)}.`, "texto-aviso"));
  const campos = elemento("div", undefined, "campos");
  campos.append(campo("Motivo", nomeDoMotivo(i.motivo, i.motivo_texto)), campo("Clínica", `${i.nome}, ${i.cidade}`), campo("Período", maiuscula(quandoPara(i, rel))));
  const nota = elemento("p", "Esta interrupção não passou pela IA: foi a própria clínica que informou.", "pequeno apoio");
  const acoesCaixa = elemento("div", undefined, "acoes");
  acoesCaixa.append(botao("Preparar plano", "principal", () => preparar(cenarioDaInformada(i, rel), `a clínica ${i.nome}`)));
  caixa.replaceChildren(topo, campos, nota, acoesCaixa);
}

async function receber() {
  $("receber").disabled = true;
  $("status").textContent = "Recebendo...";
  const d = await api({ acao: "receber" });
  if (d.erro) {
    $("status").textContent = d.erro;
    $("receber").disabled = restantes === 0;
    return;
  }
  guardar(d);
  $("status").textContent = "Chegou um aviso novo.";
  escolher({ tipo: "aviso", id: d.novo });
}

async function iniciar() {
  dados = await import("./dados.js");
  if (dados.semBanco()) {
    $("erro").textContent = "Modo sem banco: os avisos precisam do banco.";
    $("erro").hidden = false;
    return;
  }
  let lidos;
  try {
    [rede, lidos] = await Promise.all([dados.carregarRede(), api()]);
  } catch (e) {
    $("erro").textContent = `Não foi possível carregar a rede. ${e.message}`.trim();
    $("erro").hidden = false;
    return;
  }
  if (lidos.erro) {
    $("erro").textContent = lidos.erro;
    $("erro").hidden = false;
    return;
  }
  const [aprovado, todas] = await Promise.all([dados.planoAprovado(), dados.paradasInformadas()]);
  informadas = paradasPendentes(todas, aprovado, rel);
  guardar(lidos);
  $("conteudo").hidden = false;
  $("receber").hidden = false;
  $("receber").addEventListener("click", receber);
  desenharLista();
  desenharDetalhe();
  // Lê os avisos da lista para mostrar o risco no título (cada um é lido pela IA só uma vez).
  for (const a of avisos) if (!leituras.has(a.id)) await ler(a.id);
}

if (typeof document !== "undefined") iniciar();
