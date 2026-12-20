// Tela Pacientes (ESPECIFICACAO 4.3): de onde cada paciente vem, para onde vai e a opção de trocar a vaga.
import { lerCenario, salvarCenario, calcularTela, detalhar, opcoesDeTroca, sessoes, quandoPara } from "./cenario.js";
import { quando, horaMinuto, semana, horario } from "./tela.js";
import { relogio } from "./tempo.js";
import { carregarRede, semBanco, planoAprovado, mesmoPlano } from "./dados.js";

const $ = (id) => document.getElementById(id);
const POR_PAGINA = 10;

let rede;
const rel = relogio(); // a página usa o relógio de quando foi aberta
let cenario = lerCenario(rel);
let aprovado = null; // último plano aprovado, vindo do servidor
let codigos = null;  // códigos dos links dos pacientes, só quando o plano da tela é o aprovado
let r; // plano calculado
let aba = "todos";
let origem = null; // clínica de origem escolhida (só quando há mais de uma parada)
let pagina = 0;
let emTroca; // paciente da janela de troca
let opcoesAbertas = []; // opções mostradas na janela de troca
let aviso = null; // { pid, texto, trocasAntes }: mensagem depois de uma troca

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

const plural = (n, um, varios) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
const atrasadosAgora = () => r.medida.atrasados - r.medida.semVaga; // medir conta quem ficou sem vaga como atrasado
const situacao = (excesso) => (excesso > 0 ? novo("span", `✕ Atrasa ${excesso} h`, "etiqueta atraso") : novo("span", "✓ No prazo", "etiqueta ok"));

// Ordem: sem vaga, já passou do prazo, prazo em até 12 h, prioridade, depois pelo horário da nova vaga.
function ordenar(lista) {
  const peso = (d) => (!d.v ? 0 : d.passou ? 1 : d.p.vencido ? 2 : d.p.prioridade ? 3 : 4);
  return lista.sort((a, b) => peso(a) - peso(b) || (a.v?.hora ?? 0) - (b.v?.hora ?? 0) || a.p.id.localeCompare(b.p.id));
}

const FILTROS = {
  todos: () => true,
  atrasados: (d) => d.atrasado,
  transporte: (d) => d.p.transporte,
};

// Pacientes da origem escolhida, já em ordem.
const daOrigem = () => ordenar(r.afetados.filter((p) => !origem || p.clinica === origem).map((p) => detalhar(r, p)));

// "A clínica Ipê, em Santos, fica parada de 21/12 a 23/12. Os 59 pacientes dela vão para 7 clínicas."
function frase() {
  const paradas = rede.clinicas.filter((c) => cenario.paradas.includes(c.id));
  const varias = paradas.length > 1;
  const tempo = quandoPara(cenario, rel);
  const quem = varias
    ? `As clínicas ${paradas.map((c) => `${c.nome} (${c.cidade})`).join(", ").replace(/, ([^,]*)$/, " e $1")} ficam paradas ${tempo}.`
    : `A clínica ${paradas[0].nome}, em ${paradas[0].cidade}, fica parada ${tempo}.`;
  const m = r.medida;
  const destinos = Object.keys(r.recebem).length;
  let para = `Os ${m.afetados} pacientes ${varias ? "delas" : "dela"} vão para ${plural(destinos, "clínica", "clínicas")}.`;
  if (m.semVaga) para = `${m.afetados - m.semVaga} dos ${m.afetados} pacientes vão para ${plural(destinos, "clínica", "clínicas")}. ${plural(m.semVaga, "ficou", "ficaram")} sem vaga.`;
  return `${quem} ${para}`;
}

function item(d) {
  const { p, v, c, av, excesso } = d;
  const li = novo("li", undefined, `item${v ? "" : " semvaga"}${aviso?.pid === p.id ? " destaque" : ""}`);
  li.dataset.pid = p.id;
  li.tabIndex = -1;
  const casa = r.porId[p.clinica];

  // Quem é: código, situação e marcas
  const quem = novo("div", undefined, "quem");
  quem.append(novo("span", `Paciente ${p.id}`, "codigo"), v ? situacao(excesso) : novo("span", "✕ Sem vaga", "etiqueta atraso"));
  if (d.passou) quem.append(novo("span", "Passou do prazo", "etiqueta atraso"));
  else if (p.vencido) quem.append(novo("span", "Vence em até 12 h", "etiqueta atraso"));
  if (p.prioridade) quem.append(novo("span", "Prioridade", "etiqueta prioridade"));

  // De onde vem → para onde vai
  const de = novo("div", undefined, "de");
  de.append(novo("span", "De", "rotulo"), novo("strong", casa.cidade), novo("span", `Clínica ${casa.nome}`, "sub"), novo("span", "✕ parada", "etiqueta atraso"));
  const seta = novo("span", "→", "seta");
  seta.setAttribute("aria-hidden", "true");
  const para = novo("div", undefined, "para");
  para.append(novo("span", "Para", "rotulo"));
  if (v) {
    para.append(novo("strong", `${c.cidade}, ${quando(v.hora, rel)}`), novo("span", `Clínica ${c.nome}`, "sub"));
    if (d.trocada) para.append(novo("span", "Trocada pela equipe", "etiqueta prioridade"));
  } else {
    para.append(novo("strong", "Nenhuma vaga serve", "vermelho"), novo("span", "A equipe precisa resolver este caso", "sub"));
  }
  const dePara = novo("div", undefined, "de-para");
  dePara.append(de, seta, para);

  const viagem = v
    ? `${Math.round(av.viagem)} min de viagem (${Math.round(av.km)} km da casa) · ${d.saida !== null ? `Transporte sai às ${horaMinuto(d.saida)}` : "Sem transporte"}`
    : p.transporte ? "Precisa de transporte" : "Sem transporte";
  const caminho = novo("div", undefined, "caminho");
  caminho.append(dePara, novo("p", viagem, "viagem"));

  const sem = novo("div", undefined, "semana");
  sem.append(semana(sessoes(r, p, v)));

  const botoes = novo("div", undefined, "botoes");
  const trocar = botao("Trocar", "botao", () => abrirTroca(p));
  trocar.setAttribute("aria-label", `Trocar a vaga do paciente ${p.id}`);
  botoes.append(trocar);
  // "Ver como paciente": abre, em outra aba, a mensagem simulada com o link deste paciente.
  const codigo = codigos?.[p.id]?.codigo;
  if (codigo) {
    const ver = novo("a", "Ver como paciente", "botao");
    ver.href = `paciente.html?c=${encodeURIComponent(codigo)}`;
    ver.target = "_blank";
    ver.rel = "noopener";
    ver.setAttribute("aria-label", `Ver como o paciente ${p.id} (abre em outra aba)`);
    botoes.append(ver);
  }
  if (d.trocada) {
    const voltar = botao("Voltar à vaga do sistema", "botao", () => voltarAoSistema(p));
    voltar.setAttribute("aria-label", `Voltar o paciente ${p.id} à vaga do sistema`);
    botoes.append(voltar);
  }

  li.append(quem, caminho, sem, botoes);

  // Mensagem logo depois de uma troca, dentro do próprio bloco do paciente
  if (aviso?.pid === p.id) {
    const caixa = novo("div", undefined, "aviso-troca");
    caixa.setAttribute("role", "status");
    caixa.append(novo("span", aviso.texto));
    if (aviso.trocasAntes) caixa.append(botao("Desfazer", "botao", desfazer));
    li.append(caixa);
  }
  return li;
}

function desenharOrigens() {
  const varias = cenario.paradas.length > 1;
  $("origens").hidden = !varias;
  if (!varias || !cenario.paradas.includes(origem)) origem = null;
  if (!varias) return;
  const caixa = $("origens-botoes");
  caixa.replaceChildren(novo("span", "Clínica de origem:", "apoio pequeno"));
  const opcoes = [[null, "Todas"], ...cenario.paradas.map((id) => [id, `${r.porId[id].nome} (${r.porId[id].cidade})`])];
  for (const [id, nome] of opcoes) {
    const n = id ? r.afetados.filter((p) => p.clinica === id).length : r.afetados.length;
    const b = botao(`${nome}: ${n}`, "alternar", () => { origem = id; pagina = 0; aviso = null; desenhar(); });
    b.setAttribute("aria-pressed", String(origem === id));
    caixa.append(b);
  }
}

// Aviso no topo: o plano da tela já foi aprovado?
function desenharSituacao() {
  codigos = r && !semBanco() && mesmoPlano(r, cenario, aprovado) ? aprovado.sessoes : null;
  $("situacao-plano").textContent = !r ? ""
    : semBanco() ? "Modo sem banco: o plano não pode ser aprovado."
    : mesmoPlano(r, cenario, aprovado) ? `✓ Plano aprovado em ${horario(aprovado.aprovado_em)}.`
    : "Plano ainda não aprovado. Aprove na tela Rede.";
}

function desenhar() {
  $("vazio").hidden = Boolean(r);
  $("conteudo").hidden = !r;
  desenharSituacao();
  if (!r) return;

  const m = r.medida;
  $("frase").textContent = frase();
  $("resumo").replaceChildren(
    novo("span", `${m.afetados - m.atrasados} no prazo`),
    novo("span", `${atrasadosAgora()} atrasados`, atrasadosAgora() ? "ruim" : ""),
    novo("span", `${m.semVaga} sem vaga`, m.semVaga ? "ruim" : ""),
    novo("span", `${r.afetados.filter((p) => p.transporte).length} precisam de transporte`),
  );

  desenharOrigens();
  const todos = daOrigem();
  const nomes = { todos: "Todos", atrasados: "Atrasados", transporte: "Com transporte" };
  for (const b of document.querySelectorAll("[data-aba]")) {
    b.textContent = `${nomes[b.dataset.aba]} (${todos.filter(FILTROS[b.dataset.aba]).length})`;
    b.setAttribute("aria-pressed", String(b.dataset.aba === aba));
  }

  const lista = todos.filter(FILTROS[aba]);
  const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
  pagina = Math.min(pagina, paginas - 1);
  const inicio = pagina * POR_PAGINA;
  const mostrados = lista.slice(inicio, inicio + POR_PAGINA);

  $("lista").replaceChildren(...mostrados.map(item));
  $("contagem").textContent = lista.length ? `${inicio + 1} a ${inicio + mostrados.length} de ${lista.length}` : "Nenhum paciente nesta aba";
  $("anterior").disabled = pagina === 0;
  $("seguinte").disabled = pagina >= paginas - 1;
}

// ---------- Troca de vaga ----------

// Muda as trocas, refaz o plano e mostra o paciente com uma mensagem, na página em que ele ficou.
function mudarTrocas(pid, trocas, texto) {
  const antes = atrasadosAgora();
  const trocasAntes = cenario.trocas;
  cenario = { ...cenario, trocas };
  salvarCenario(cenario);
  r = calcularTela(rede, cenario, rel, aprovado);

  let lista = daOrigem().filter(FILTROS[aba]);
  if (!lista.some((d) => d.p.id === pid)) {
    aba = "todos"; // na aba atual ele não aparece mais (por exemplo, deixou de estar atrasado)
    lista = daOrigem();
  }
  pagina = Math.floor(lista.findIndex((d) => d.p.id === pid) / POR_PAGINA);

  const depois = atrasadosAgora();
  aviso = { pid, texto: `${texto} Atrasados no plano: ${antes === depois ? `continuam ${depois}` : `${antes} → ${depois}`}.`, trocasAntes };
  desenhar();
  const bloco = document.querySelector(`[data-pid="${pid}"]`);
  bloco?.scrollIntoView({ block: "center" });
  bloco?.focus({ preventScroll: true });
}

const onde = (v) => `${r.porId[v.clinica].cidade}, ${quando(v.hora, rel)}`;

function voltarAoSistema(p) {
  const { [p.id]: _, ...resto } = cenario.trocas;
  const semTroca = calcularTela(rede, { ...cenario, trocas: resto }, rel, aprovado);
  const v = semTroca.vagaPorId[semTroca.plano[p.id]];
  mudarTrocas(p.id, resto, `Paciente ${p.id} voltou à vaga do sistema${v ? `: ${onde(v)}` : ""}.`);
}

function desfazer() {
  const { pid, trocasAntes } = aviso;
  mudarTrocas(pid, trocasAntes, "Troca desfeita.");
  aviso.trocasAntes = null; // não há o que desfazer depois de desfazer
  desenhar();
  document.querySelector(`[data-pid="${pid}"]`)?.focus({ preventScroll: true });
}

function abrirTroca(p) {
  emTroca = p;
  const d = detalhar(r, p);
  opcoesAbertas = opcoesDeTroca(r, p);
  $("troca-titulo").textContent = `Trocar a vaga do paciente ${p.id}`;
  $("troca-atual").textContent = d.v ? onde(d.v) : "Sem vaga";
  $("troca-atual-sub").textContent = d.v
    ? `Clínica ${d.c.nome} · ${Math.round(d.av.viagem)} min de viagem · ${d.excesso > 0 ? `atrasa ${d.excesso} h` : "no prazo"}`
    : "Nenhuma vaga serve no plano atual.";

  // Um cartão por opção, com a diferença de viagem em relação à vaga atual
  const cartoes = opcoesAbertas.map((o) => {
    const label = novo("label", undefined, "cartao");
    const radio = novo("input");
    radio.type = "radio";
    radio.name = "vaga";
    radio.value = o.v.id;
    radio.addEventListener("change", escolheuOpcao);
    let viagem = `${Math.round(o.av.viagem)} min de viagem`;
    if (d.v) {
      const dm = Math.round(o.av.viagem) - Math.round(d.av.viagem);
      viagem += dm === 0 ? " (igual)" : ` (${dm > 0 ? "+" : "−"}${Math.abs(dm)} min)`;
    }
    const texto = novo("span");
    texto.append(novo("strong", onde(o.v)), novo("span", `Clínica ${o.c.nome} · ${viagem}`, "sub"));
    label.append(radio, texto, situacao(o.excesso));
    return label;
  });
  $("troca-opcoes").replaceChildren(...cartoes);
  $("troca-campo").hidden = !cartoes.length;
  $("troca-confirmar").hidden = !cartoes.length;
  $("troca-confirmar").disabled = true;
  $("troca-alerta").hidden = true;
  $("troca-nenhuma").hidden = cartoes.length > 0;
  $("troca").showModal();
}

function escolhida() {
  const id = $("troca-opcoes").querySelector("input:checked")?.value;
  return opcoesAbertas.find((o) => o.v.id === id);
}

function escolheuOpcao() {
  const o = escolhida();
  $("troca-confirmar").disabled = !o;
  $("troca-alerta").hidden = !o || o.excesso === 0;
}

function fecharTroca() {
  const o = escolhida();
  if ($("troca").returnValue === "trocar" && emTroca && o) {
    mudarTrocas(emTroca.id, { ...cenario.trocas, [emTroca.id]: o.v.id }, `Paciente ${emTroca.id} agora vai para ${onde(o.v)}.`);
  }
  $("troca").returnValue = "";
  emTroca = null;
}

// ---------- Início ----------

async function iniciar() {
  try {
    rede = await carregarRede();
  } catch (e) {
    if (e.message) $("erro").textContent = `Não foi possível carregar a rede. Motivo: ${e.message}`;
    $("erro").hidden = false;
    return;
  }
  for (const b of document.querySelectorAll("[data-aba]")) {
    b.addEventListener("click", () => { aba = b.dataset.aba; pagina = 0; aviso = null; desenhar(); });
  }
  $("anterior").addEventListener("click", () => { pagina--; aviso = null; desenhar(); });
  $("seguinte").addEventListener("click", () => { pagina++; aviso = null; desenhar(); });
  $("troca").addEventListener("close", fecharTroca);
  aprovado = await planoAprovado();
  r = calcularTela(rede, cenario, rel, aprovado);
  desenhar();
}

iniciar();
