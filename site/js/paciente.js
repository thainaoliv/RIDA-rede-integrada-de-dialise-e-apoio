// Página do paciente (ESPECIFICACAO 4.6): a mensagem simulada e a sessão.
// Abre por um link com código sorteado, sem login. Os dados vêm de api/sessao.php.
import { montarParada, avaliar, saida } from "./calculo.js";
import { sessoes, quandoPara } from "./cenario.js";
import { semana, horaMinuto, diaEHora, maiuscula } from "./tela.js";
import { relogio } from "./tempo.js";
import { PERGUNTAS, MOTIVOS_PEDIDO, responder as responderPergunta } from "./conversa.js";

// Monta o que a página mostra com o calculo.js, como na tela Pacientes:
// a última sessão, a viagem, a saída do transporte e a semana.
// d: a resposta de api/sessao.php.
export function montarSessao(d, rel) {
  // Se o relógio do computador estiver em outra semana que o do servidor, acerta as horas.
  const desvio = d.base === rel.base ? 0 : rel.horaDoDia(d.base);
  const inicio = d.inicio + desvio;
  const hora = d.hora === null ? null : d.hora + desvio;

  // Só este paciente e a clínica dele, parada: montarParada devolve a última sessão e a perdida.
  const rede = { pacientes: [{ ...d.paciente, clinica: d.origem.id }], clinicas: [d.origem], livres: {} };
  const [p] = montarParada(rede, [d.origem.id], inicio, 1e6).afetados;
  const v = d.destino && hora !== null ? { clinica: d.destino.id, hora } : null;
  const av = v && avaliar(p, v, d.destino, inicio);
  return {
    p, v, inicio,
    // meia-noite do último dia da parada (null nos planos antigos, sem datas)
    fim: d.ate ? rel.horaDoDia(d.ate) + 24 : null,
    viagem: av ? Math.round(av.viagem) : null,
    saida: v && p.transporte ? saida(v, av.viagem) : null,
    semana: sessoes({ inicio, rel }, p, v),
  };
}

const $ = (id) => document.getElementById(id);
let codigo;
let enviando = false;
let atual = null; // resposta já salva
let dados, sessao, rel; // a sessão aberta, para a conversa

const TEXTO_RESPOSTA = {
  vou: "✓ Resposta salva: você vai conseguir ir.",
  preciso_de_ajuda: "✓ Pedido de ajuda salvo. A equipe da clínica vai entrar em contato.",
};

function falhou(texto) {
  $("carregando").hidden = true;
  $("falha").textContent = texto;
  $("falha").hidden = false;
}

function mostrarResposta(resposta) {
  for (const b of document.querySelectorAll("[data-resposta]")) {
    b.setAttribute("aria-pressed", String(b.dataset.resposta === resposta));
    b.disabled = enviando;
  }
  $("resposta").textContent = TEXTO_RESPOSTA[resposta] ?? "";
  $("resposta").className = "situacao";
}

async function responder(resposta) {
  enviando = true;
  mostrarResposta(resposta);
  $("resposta").textContent = "Salvando…";
  try {
    const r = await fetch("api/sessao.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codigo, resposta }),
    });
    const dados = await r.json();
    enviando = false;
    if (!r.ok) throw new Error(dados.erro === "banco" ? "" : dados.erro);
    atual = dados.resposta;
    mostrarResposta(atual);
  } catch (e) {
    enviando = false;
    mostrarResposta(atual);
    $("resposta").textContent = `✕ ${e.message || "Não foi possível salvar. Tente de novo."}`;
    $("resposta").className = "situacao falhou";
  }
}

function desenhar(d) {
  rel = relogio();
  const s = montarSessao(d, rel);
  dados = d;
  sessao = s;
  const parada = `A clínica ${d.origem.nome}, em ${d.origem.cidade}, tem interrupção ${quandoPara(d, rel)}`.trim() + ".";

  // 1. Mensagem simulada
  if (s.v) {
    $("msg-titulo").textContent = "Sua sessão mudou de lugar";
    $("msg-texto").textContent = `${maiuscula(diaEHora(s.v.hora, rel))}, em ${d.destino.cidade}.`;
  } else {
    $("msg-titulo").textContent = "Sua sessão precisa ser remarcada";
    $("msg-texto").textContent = "A equipe da clínica vai entrar em contato.";
  }

  // 2. A sessão
  $("motivo").textContent = s.v ? `${parada} Por isso a sua sessão foi marcada nesta clínica.` : parada;
  $("sessao-vaga").hidden = !s.v;
  $("sessao-sem-vaga").hidden = Boolean(s.v);
  $("titulo-sessao").textContent = s.v ? maiuscula(diaEHora(s.v.hora, rel)) : "Ainda sem vaga";
  if (s.v) {
    $("clinica").textContent = `Clínica ${d.destino.nome}`;
    $("cidade").textContent = `${d.destino.cidade} · ${s.viagem} min de viagem`;
    const comTransporte = s.saida !== null;
    $("transporte").textContent = comTransporte ? `Transporte sai às ${horaMinuto(s.saida)}` : "Sem transporte combinado";
    $("transporte-sub").textContent = comTransporte ? "Esteja pronto nesse horário." : "Se precisar, peça em Tirar dúvidas.";
  }
  $("semana").replaceChildren(semana(s.semana));

  $("antigo").hidden = !d.antigo;
  $("responder").hidden = d.antigo;
  atual = d.resposta === "sem_resposta" ? null : d.resposta;
  if (!d.antigo) mostrarResposta(atual);

  $("carregando").hidden = true;
  $("mensagem").hidden = false;
}

// ---------- Dúvidas (chatbot) ----------

function elemento(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

function botaoAcao(texto, aoClicar, classe = "botao") {
  const b = elemento("button", texto, classe);
  b.type = "button";
  b.addEventListener("click", aoClicar);
  return b;
}

// Põe uma mensagem na conversa e rola até ela. quem: "pessoa" ou "sira".
function mensagem(quem, texto, extras = [], classe = "") {
  const m = elemento("div", undefined, `msg ${quem} ${classe}`.trim());
  m.append(elemento("p", texto), ...extras);
  $("conversa").append(m);
  m.scrollIntoView({ block: "nearest", behavior: "smooth" });
  return m;
}

function acoes(...botoes) {
  const caixa = elemento("div", undefined, "acoes");
  caixa.append(...botoes);
  return caixa;
}

function perguntar(id) {
  const pergunta = PERGUNTAS.find((p) => p.id === id);
  document.querySelector(`#perguntas [data-id="${id}"]`)?.classList.add("feita"); // já perguntada: fica mais clara
  mensagem("pessoa", pergunta.texto);
  const r = responderPergunta(id, sessao, dados, rel);
  const extras = [];
  if (r.fonte) {
    const link = elemento("a", `Fonte: ${r.fonte.nome}`);
    link.href = r.fonte.url;
    link.target = "_blank";
    link.rel = "noopener";
    const p = elemento("p", undefined, "fonte");
    p.append(link);
    extras.push(p);
  }
  if (r.acao === "transporte") extras.push(acoes(botaoAcao("Pedir transporte", () => pedir("transporte"))));
  if (r.acao === "equipe") extras.push(acoes(botaoAcao("Falar com a equipe", escolherMotivo)));
  mensagem("sira", r.texto, extras);
}

// "Falar com a equipe": o motivo é escolhido numa lista, sem texto livre.
function escolherMotivo() {
  mensagem("pessoa", "Quero falar com a equipe.");
  const botoes = Object.entries(MOTIVOS_PEDIDO).map(([motivo, nome]) => botaoAcao(nome, () => pedir(motivo)));
  mensagem("sira", "Sobre o que você quer falar?", [acoes(...botoes)]);
}

async function pedir(motivo) {
  mensagem("pessoa", motivo === "transporte" ? "Preciso de transporte." : `Motivo: ${MOTIVOS_PEDIDO[motivo]}.`);
  try {
    const r = await fetch("api/pedidos.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codigo, motivo }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.erro === "banco" ? "" : d.erro);
    mensagem("sira", d.novo
      ? "Pedido enviado. A equipe vai entrar em contato com você."
      : `Você já tem um pedido esperando a equipe (${MOTIVOS_PEDIDO[d.motivo].toLowerCase()}). Ela vai entrar em contato com você.`);
  } catch (e) {
    mensagem("sira", `✕ ${e.message || "Não foi possível enviar o pedido. Tente de novo."}`, [], "alerta");
  }
}

function passandoMal() {
  mensagem("pessoa", "Estou passando mal.");
  const ligar = elemento("a", "Ligar para o 192", "botao ligar-192");
  ligar.href = "tel:192";
  mensagem("sira", "Ligue agora para o 192 (SAMU).", [acoes(ligar)], "alerta");
}

function mostrar(tela) {
  for (const id of ["mensagem", "sessao", "duvidas"]) $(id).hidden = id !== tela;
}

function abrirDuvidas() {
  mostrar("duvidas");
  document.title = "Dúvidas · RIDA";
  $("titulo-duvidas").focus();
}

async function iniciar() {
  codigo = new URLSearchParams(location.search).get("c") ?? "";
  for (const b of document.querySelectorAll("[data-resposta]")) {
    b.addEventListener("click", async () => {
      await responder(b.dataset.resposta);
      if (b.dataset.resposta === "preciso_de_ajuda") abrirDuvidas();
    });
  }
  // Perguntas prontas em botões arredondados (sem campo de texto)
  for (const p of PERGUNTAS) {
    const b = botaoAcao(p.texto, () => perguntar(p.id), "chip");
    b.dataset.id = p.id;
    $("perguntas").append(b);
  }
  $("tirar-duvidas").addEventListener("click", abrirDuvidas);
  $("falar").addEventListener("click", escolherMotivo);
  $("mal").addEventListener("click", passandoMal);
  $("voltar").addEventListener("click", () => {
    mostrar("sessao");
    document.title = "Minha sessão · RIDA";
    $("titulo-sessao").focus();
  });
  $("ver-detalhes").addEventListener("click", () => {
    mostrar("sessao");
    document.title = "Minha sessão · RIDA";
    $("titulo-sessao").focus();
  });

  if (!/^[0-9a-f]{32}$/.test(codigo)) return falhou("Link inválido ou vencido.");
  try {
    const r = await fetch(`api/sessao.php?codigo=${codigo}`);
    const d = await r.json();
    if (!r.ok) return falhou(d.erro === "banco" ? "Não foi possível abrir a sessão agora. Tente de novo mais tarde." : d.erro);
    desenhar(d);
  } catch {
    falhou("Não foi possível abrir a sessão agora. Tente de novo mais tarde.");
  }
}

if (typeof document !== "undefined") iniciar();
