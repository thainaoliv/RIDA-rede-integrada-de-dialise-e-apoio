// Tela Rede (ESPECIFICACAO 4.2): a coordenação marca as clínicas paradas e vê o plano sugerido.
import { criarMapa } from "./mapa.js";
import { vazio, lerCenario, salvarCenario, calcularTela, descrever, temCenario, cenarioDoAprovado, paradasPendentes, cenarioDaInformada, quandoPara } from "./cenario.js";
import { quando, horario, agoraPorExtenso } from "./tela.js";
import { relogio, somarDias, erroNasDatas, DIAS_ATE_INICIO, DIAS_DE_PARADA } from "./tempo.js";
import { carregarRede, semBanco, MOTIVOS, nomeDoMotivo, limparTexto, planoAprovado, aprovarPlano, sessoesDoPlano, mesmoPlano, transporteDoPlano, paradasInformadas } from "./dados.js";

const $ = (id) => document.getElementById(id);
const pessoas = (n) => (n === 1 ? "1 paciente" : `${n} pacientes`);

let rede;
let mapa;
const rel = relogio(); // a página usa o relógio de quando foi aberta
const abaNova = !temCenario(); // sem parada montada nesta aba: abre o plano aprovado
let cenario = lerCenario(rel);
let r = null;          // plano calculado na tela
let aprovado = null;   // último plano aprovado, vindo do servidor
let enviando = false;
let informadas = [];   // paradas informadas pelas clínicas (api/historico.php)

// Toda mudança de parada ou de datas desfaz o turno extra e as trocas, porque o plano muda inteiro.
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
  // O ✕ da clínica parada vem do CSS, pelo aria-pressed.
  for (const b of $("clinicas").children) b.setAttribute("aria-pressed", String(cenario.paradas.includes(b.dataset.id)));
  const n = cenario.paradas.length;
  $("mapa-estado").textContent = n === 0 ? "Nenhuma clínica com interrupção" : n === 1 ? "1 clínica com interrupção" : `${n} clínicas com interrupção`;
  // Limites do calendário: começa de hoje até daqui a 3 dias; termina no máximo 3 dias depois.
  $("de").min = rel.hoje;
  $("de").max = somarDias(rel.hoje, DIAS_ATE_INICIO);
  $("ate").min = cenario.de;
  $("ate").max = somarDias(cenario.de, DIAS_DE_PARADA - 1);
  $("de").value = cenario.de;
  $("ate").value = cenario.ate;
  $("so-hoje").setAttribute("aria-pressed", String(cenario.de === rel.hoje && cenario.ate === rel.hoje));
  $("limite-datas").textContent = `${frasePeriodo(cenario.de, cenario.ate)} Começa em até 3 dias e dura no máximo 3.`;
}

// "Período de 3 dias, de 20/12/2026 a 22/12/2026." As datas vêm como "2026-12-20".
function frasePeriodo(de, ate) {
  if (!de || !ate || ate < de) return "";
  const data = (d) => d.split("-").reverse().join("/");
  const dias = Math.round((Date.parse(ate) - Date.parse(de)) / 86400000) + 1;
  return dias === 1 ? `Período de 1 dia: ${data(de)}.` : `Período de ${dias} dias, de ${data(de)} a ${data(ate)}.`;
}

function desenharPlano(r) {
  $("nada").hidden = Boolean(r);
  $("plano").hidden = !r;
  $("cenario").hidden = !r;
  const erro = erroNasDatas(cenario.de, cenario.ate, rel);
  $("nada").textContent = cenario.paradas.length && erro
    ? erro
    : "Nenhuma clínica com interrupção. Toque em uma clínica no mapa ou nas opções acima.";

  // Os cartões aparecem sempre: zero sem clínica parada, "–" quando as datas não valem.
  const m = r ? r.medida : null;
  const valor = (n) => (m ? n : cenario.paradas.length ? "–" : 0);
  $("n-afetados").textContent = valor(m?.afetados);
  $("n-prazo").textContent = valor(m && m.afetados - m.atrasados);
  $("n-atrasados").textContent = valor(m && m.atrasados - m.semVaga); // medir conta quem ficou sem vaga como atrasado
  $("n-semvaga").textContent = valor(m?.semVaga);
  $("linha-atrasados").className = m && m.atrasados - m.semVaga ? "resumo-cartao ruim" : "resumo-cartao";
  $("linha-semvaga").className = m && m.semVaga ? "resumo-cartao ruim" : "resumo-cartao";
  if (!r) return;

  $("cenario").textContent = descrever(rede, cenario, rel) +
    (m.afetados ? "" : ". Nenhum paciente tem sessão nesse período (domingo não há sessão).");

  $("alerta-semvaga").hidden = !m.semVaga;
  $("alerta-semvaga").textContent = `✕ ${pessoas(m.semVaga)} sem vaga. Veja quem são na tela Pacientes.`;

  // Turno extra: só aparece se deixa menos gente atrasada.
  $("extra").hidden = !r.extra;
  if (r.extra) {
    const c = r.porId[r.extra.clinica];
    const hoje = Math.floor(r.extra.hora / 24) === Math.floor(rel.hora / 24);
    $("extra-titulo").textContent = `Turno extra em ${c.cidade}`;
    $("extra-texto").textContent =
      `${r.extra.extra.length} vagas ${hoje ? `hoje, às ${r.extra.hora % 24}h` : quando(r.extra.hora, rel)}, na clínica ${c.nome}. ` +
      `Atrasados caem de ${r.semExtra.atrasados} para ${r.extra.medida.atrasados}.` +
      (r.usarExtra ? " Incluído no plano." : "");
    $("extra-botao").textContent = r.usarExtra ? "Tirar do plano" : "Incluir no plano";
  }

  // Para onde vão: da cidade que mais recebe para a que menos recebe.
  // A barra mostra a quantidade em relação à cidade que mais recebe.
  const ordem = Object.entries(r.recebem).sort((a, b) => b[1] - a[1]);
  const maior = ordem.length ? ordem[0][1] : 1;
  $("destinos").replaceChildren(...ordem.map(([id, n]) => {
    const cidade = document.createElement("strong");
    cidade.textContent = r.porId[id].cidade;
    const nome = document.createElement("span");
    nome.className = "nome";
    nome.textContent = ` · Clínica ${r.porId[id].nome}`;
    const esquerda = document.createElement("span");
    esquerda.append(cidade, nome);
    const qtd = document.createElement("strong");
    qtd.textContent = n; // o título da lista diz "pacientes"
    const linha = document.createElement("div");
    linha.className = "linha";
    linha.append(esquerda, qtd);
    const barra = document.createElement("div");
    barra.className = "barra";
    barra.style.width = `${(n / maior) * 100}%`;
    const fundo = document.createElement("div");
    fundo.className = "fundo-barra";
    fundo.setAttribute("aria-hidden", "true");
    fundo.append(barra);
    const li = document.createElement("li");
    li.append(linha, fundo);
    return li;
  }));
}

// Motivo e botão "Aprovar plano". O servidor confere as vagas antes de salvar.
function desenharAprovacao() {
  const igual = mesmoPlano(r, cenario, aprovado);
  $("ultimo").hidden = !aprovado || igual;
  if (aprovado) $("ultimo").textContent = `Último plano aprovado: ${descrever(rede, aprovado, rel)}, em ${horario(aprovado.aprovado_em)}.`;
  if (!r) return;

  $("motivo").value = cenario.motivo; // a lista nunca fica desligada
  const outro = cenario.motivo === "outro";
  $("motivo-outro").hidden = !outro;
  if ($("motivo-texto").value !== (cenario.motivoTexto ?? "")) $("motivo-texto").value = cenario.motivoTexto ?? "";
  const faltaTexto = outro && limparTexto(cenario.motivoTexto).length < 3;
  let texto = "";
  if (semBanco()) texto = "Modo sem banco: o plano não pode ser aprovado.";
  else if (igual) texto = `✓ Plano aprovado em ${horario(aprovado.aprovado_em)}. Motivo: ${nomeDoMotivo(aprovado.motivo, aprovado.motivo_texto)}.`;
  else if (!cenario.motivo) texto = "Escolha o motivo para aprovar.";
  else if (faltaTexto) texto = "Escreva o motivo para aprovar.";
  else if (aprovado) texto = "Ao aprovar, este plano passa a valer no lugar do anterior.";
  $("aprovacao").textContent = texto;
  $("aprovacao").className = igual ? "apoio pequeno feito" : "apoio pequeno";
  $("aprovar").disabled = semBanco() || igual || !cenario.motivo || faltaTexto || enviando;
  $("aprovar").textContent = igual ? "Plano aprovado" : enviando ? "Aprovando…" : "Aprovar plano";
}

async function aprovar() {
  if (!r || !cenario.motivo) return;
  enviando = true;
  desenharAprovacao();
  const resposta = await aprovarPlano({
    paradas: cenario.paradas,
    de: cenario.de,
    ate: cenario.ate,
    base: rel.base,   // o servidor confere se o relógio dele e o deste computador combinam
    agora: rel.hora,
    motivo: cenario.motivo,
    motivo_texto: cenario.motivo === "outro" ? limparTexto(cenario.motivoTexto) : null,
    extra: r.usarExtra ? { clinica: r.extra.clinica, hora: r.extra.hora } : null,
    sessoes: sessoesDoPlano(r),
    transporte: transporteDoPlano(r), // pacientes a quem a coordenação incluiu transporte
    atrasados: r.medida.atrasados,
  });
  enviando = false;
  if (resposta.plano) aprovado = resposta.plano;
  desenharAprovacao();
  desenharInformadas(); // a parada informada que o plano cobre sai da lista
  if (resposta.erro) {
    $("aprovacao").textContent = `✕ ${resposta.erro}`;
    $("aprovacao").className = "apoio pequeno falhou";
  }
}

// Paradas informadas pelas clínicas que ainda pedem plano. "Preparar plano" monta a parada na Rede.
function desenharInformadas() {
  const pendentes = paradasPendentes(informadas, aprovado, rel);
  $("avisos-clinicas").hidden = !pendentes.length;
  $("informadas").replaceChildren(...pendentes.map((i) => {
    const li = document.createElement("li");
    li.className = "informada";
    const texto = document.createElement("p");
    const quem = document.createElement("strong");
    quem.textContent = `Clínica ${i.nome} (${i.cidade}):`;
    texto.append(quem, ` interrupção ${quandoPara(i, rel)}. Motivo: ${nomeDoMotivo(i.motivo, i.motivo_texto)}. Informada em ${horario(i.informada_em)}.`);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "botao principal";
    b.textContent = "Preparar plano";
    b.setAttribute("aria-label", `Preparar plano para a interrupção da clínica ${i.nome}`);
    b.addEventListener("click", () => {
      cenario = cenarioDaInformada(i, rel);
      salvarCenario(cenario);
      desenhar();
      $("informada-status").textContent = `Clínica ${i.nome} marcada com as datas e o motivo informados. Confira o plano abaixo e aprove.`;
    });
    li.append(texto, b);
    return li;
  }));
  if (!pendentes.length) $("informada-status").textContent = "";
}

function desenhar() {
  desenharInformadas();
  desenharControles();
  r = calcularTela(rede, cenario, rel, aprovado);
  mapa.mostrar({ paradas: cenario.paradas, recebem: r ? r.recebem : {} });
  desenharPlano(r);
  desenharAprovacao();
}

async function iniciar() {
  $("agora").textContent = `Agenda de hoje · ${agoraPorExtenso()}`;
  try {
    rede = await carregarRede();
  } catch (e) {
    if (e.message) $("erro").textContent = `Não foi possível carregar a rede. Motivo: ${e.message}`;
    $("erro").hidden = false;
    return;
  }

  // Um botão por clínica, na lista acima do mapa
  for (const c of rede.clinicas) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "alternar clinica-btn";
    b.dataset.id = c.id;
    const nome = document.createElement("span");
    nome.className = "nome";
    nome.textContent = `(${c.nome})`;
    b.append(c.cidade, nome);
    b.addEventListener("click", () => alternarClinica(c.id));
    $("clinicas").append(b);
  }
  // Ao mudar o início, o fim acompanha se sair do limite.
  $("de").addEventListener("change", () => {
    const de = $("de").value;
    if (!de) return desenharControles(); // campo apagado: volta a mostrar a data escolhida
    const ate = cenario.ate < de || cenario.ate > somarDias(de, DIAS_DE_PARADA - 1) ? de : cenario.ate;
    mudar({ de, ate });
  });
  $("ate").addEventListener("change", () => ($("ate").value ? mudar({ ate: $("ate").value }) : desenharControles()));
  $("so-hoje").addEventListener("click", () => mudar({ de: rel.hoje, ate: rel.hoje }));
  $("exemplo").addEventListener("click", () => mudar({ ...vazio(rel), paradas: ["ipe"] }));
  $("recomecar").addEventListener("click", () => mudar(vazio(rel)));
  $("extra-botao").addEventListener("click", () => {
    cenario = { ...cenario, extra: !cenario.extra, trocas: {} };
    salvarCenario(cenario);
    desenhar();
  });

  for (const [valor, nome] of Object.entries(MOTIVOS)) $("motivo").append(new Option(nome, valor));
  $("motivo").addEventListener("change", () => {
    cenario = { ...cenario, motivo: $("motivo").value };
    salvarCenario(cenario);
    desenharAprovacao();
  });
  $("motivo-texto").addEventListener("input", () => {
    cenario = { ...cenario, motivoTexto: $("motivo-texto").value };
    salvarCenario(cenario);
    desenharAprovacao();
  });
  $("aprovar").addEventListener("click", aprovar);

  mapa = criarMapa($("mapa"), rede.clinicas, alternarClinica);
  [aprovado, informadas] = await Promise.all([planoAprovado(), paradasInformadas()]);
  const doAprovado = abaNova && cenarioDoAprovado(rede, aprovado, rel);
  if (doAprovado) { cenario = doAprovado; salvarCenario(cenario); }
  desenhar();
}

iniciar();
