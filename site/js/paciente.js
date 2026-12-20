// Página do paciente (ESPECIFICACAO 4.6): a mensagem simulada e a sessão.
// Abre por um link com código sorteado, sem login. Os dados vêm de api/sessao.php.
import { montarParada, avaliar, saida } from "./calculo.js";
import { sessoes, quandoPara } from "./cenario.js";
import { semana, horaMinuto, diaEHora, maiuscula } from "./tela.js";
import { relogio } from "./tempo.js";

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
    p, v,
    viagem: av ? Math.round(av.viagem) : null,
    saida: v && p.transporte ? saida(v, av.viagem) : null,
    semana: sessoes({ inicio, rel }, p, v),
  };
}

const $ = (id) => document.getElementById(id);
let codigo;
let enviando = false;
let atual = null; // resposta já salva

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
  const rel = relogio();
  const s = montarSessao(d, rel);
  const parada = `A clínica ${d.origem.nome}, em ${d.origem.cidade}, fica parada ${quandoPara(d, rel)}`.trim() + ".";

  // 1. Mensagem simulada
  if (s.v) {
    $("msg-titulo").textContent = "Sua sessão mudou de lugar";
    $("msg-texto").textContent = `${maiuscula(diaEHora(s.v.hora, rel))}, em ${d.destino.cidade}.`;
  } else {
    $("msg-titulo").textContent = "Sua sessão precisa ser remarcada";
    $("msg-texto").textContent = "A equipe da clínica vai entrar em contato.";
  }

  // 2. A sessão
  $("motivo").textContent = parada;
  $("sessao-vaga").hidden = !s.v;
  $("sessao-sem-vaga").hidden = Boolean(s.v);
  $("titulo-sessao").textContent = s.v ? maiuscula(diaEHora(s.v.hora, rel)) : "Ainda sem vaga";
  if (s.v) {
    $("clinica").textContent = `Clínica ${d.destino.nome}`;
    $("cidade").textContent = `${d.destino.cidade}, ${s.viagem} min de viagem`;
    $("transporte").textContent = s.saida !== null ? `O transporte sai às ${horaMinuto(s.saida)}` : "Sem transporte combinado";
  }
  $("semana").replaceChildren(semana(s.semana));

  $("antigo").hidden = !d.antigo;
  $("responder").hidden = d.antigo;
  atual = d.resposta === "sem_resposta" ? null : d.resposta;
  if (!d.antigo) mostrarResposta(atual);

  $("carregando").hidden = true;
  $("mensagem").hidden = false;
}

async function iniciar() {
  codigo = new URLSearchParams(location.search).get("c") ?? "";
  for (const b of document.querySelectorAll("[data-resposta]")) {
    b.addEventListener("click", () => responder(b.dataset.resposta));
  }
  $("ver-detalhes").addEventListener("click", () => {
    $("mensagem").hidden = true;
    $("sessao").hidden = false;
    document.title = "Minha sessão · SIRA";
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
