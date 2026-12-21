// Tela Pacientes (ESPECIFICACAO 4.3): de onde cada paciente vem, para onde vai e a opção de trocar a vaga.
import { lerCenario, salvarCenario, calcularTela, detalhar, opcoesDeTroca, sessoes, quandoPara, temCenario, cenarioDoAprovado } from "./cenario.js";
import { quando, horaMinuto, semana, horario } from "./tela.js";
import { relogio } from "./tempo.js";
import { carregarRede, semBanco, planoAprovado, mesmoPlano, pedidosDeAjuda, marcarAtendido } from "./dados.js";

const $ = (id) => document.getElementById(id);
const POR_PAGINA = 10;

let rede;
const rel = relogio(); // a página usa o relógio de quando foi aberta
const abaNova = !temCenario(); // sem parada montada nesta aba: abre o plano aprovado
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
let pedidos = []; // pedidos de ajuda da simulação, vindos do servidor
let erroPedidos = ""; // por que os pedidos não vieram
let avisoPedido = null; // { id, texto, desfazer? }: mensagem dentro do pedido, depois de uma ação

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
const situacao = (excesso) => (excesso > 0 ? novo("span", `✕ Atrasa ${excesso} h`, "etiqueta atraso") : novo("span", "✓ No prazo", "etiqueta bom"));

// Ordem: sem vaga, já passou do prazo, prazo em até 12 h, prioridade, depois pelo horário da nova vaga.
function ordenar(lista) {
  const peso = (d) => (!d.v ? 0 : d.passou ? 1 : d.p.vencido ? 2 : d.p.prioridade ? 3 : 4);
  return lista.sort((a, b) => peso(a) - peso(b) || (a.v?.hora ?? 0) - (b.v?.hora ?? 0) || a.p.id.localeCompare(b.p.id));
}

const FILTROS = {
  todos: () => true,
  atrasados: (d) => d.atrasado,
  transporte: (d) => d.p.transporte,
  pedidos: () => false, // a aba de pedidos mostra pedidos, não pacientes
};

// Pacientes da origem escolhida, já em ordem.
const daOrigem = () => ordenar(r.afetados.filter((p) => !origem || p.clinica === origem).map((p) => detalhar(r, p)));

// ["A clínica Ipê, em Santos, tem interrupção de 21/12 a 23/12.", "Os 59 pacientes dela vão para 7 clínicas."]
function frase() {
  const paradas = rede.clinicas.filter((c) => cenario.paradas.includes(c.id));
  const varias = paradas.length > 1;
  const tempo = quandoPara(cenario, rel);
  const quem = varias
    ? `As clínicas ${paradas.map((c) => `${c.nome} (${c.cidade})`).join(", ").replace(/, ([^,]*)$/, " e $1")} têm interrupção ${tempo}.`
    : `A clínica ${paradas[0].nome}, em ${paradas[0].cidade}, tem interrupção ${tempo}.`;
  const m = r.medida;
  const destinos = Object.keys(r.recebem).length;
  let para = `Os ${m.afetados} pacientes ${varias ? "delas" : "dela"} vão para ${plural(destinos, "clínica", "clínicas")}.`;
  if (m.semVaga) para = `${m.afetados - m.semVaga} dos ${m.afetados} pacientes vão para ${plural(destinos, "clínica", "clínicas")}. ${plural(m.semVaga, "ficou", "ficaram")} sem vaga.`;
  return [quem, para];
}

function item(d) {
  const { p, v, c, av, excesso } = d;
  const li = novo("li", undefined, `item${v ? "" : " semvaga"}${aviso?.pid === p.id ? " destaque" : ""}`);
  li.dataset.pid = p.id;
  li.tabIndex = -1;
  const casa = r.porId[p.clinica];

  // Quem é: código, marcas e a viagem
  const marcas = novo("div", undefined, "marcas");
  marcas.append(v ? situacao(excesso) : novo("span", "✕ Sem vaga", "etiqueta atraso"));
  if (d.passou) marcas.append(novo("span", "Passou do prazo", "etiqueta atraso"));
  else if (p.vencido) marcas.append(novo("span", "Vence em até 12 h", "etiqueta atraso"));
  if (p.prioridade) marcas.append(novo("span", "Prioridade", "etiqueta prioridade"));
  const viagem = v
    ? `${Math.round(av.viagem)} min de viagem (${Math.round(av.km)} km da casa) · ${d.saida !== null ? `Transporte sai às ${horaMinuto(d.saida)}` : "Sem transporte"}`
    : p.transporte ? "Precisa de transporte" : "Sem transporte";
  const quem = novo("div", undefined, "quem");
  quem.append(novo("span", `Paciente ${p.id}`, "codigo"), marcas, novo("p", viagem, "viagem"));

  // De onde vem e para onde vai
  const de = novo("div", undefined, "de");
  de.append(novo("span", "De", "rotulo"), novo("strong", casa.cidade), novo("span", `Clínica ${casa.nome}`, "sub"), novo("span", "interrupção", "parada-marca"));
  const para = novo("div", undefined, "para");
  para.append(novo("span", "Para", "rotulo"));
  if (v) {
    para.append(novo("strong", c.cidade), novo("span", `Clínica ${c.nome} · ${quando(v.hora, rel)}`, "sub"));
    if (d.trocada) para.append(novo("span", "Trocada pela equipe", "etiqueta prioridade"));
    if (d.transporteIncluido) para.append(novo("span", "Transporte incluído pela equipe", "etiqueta prioridade"));
  } else {
    para.append(novo("strong", "Nenhuma vaga serve", "vermelho"), novo("span", "A equipe precisa resolver este caso", "sub"));
  }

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

  li.append(quem, de, para, sem, botoes);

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

// ---------- Pedidos de ajuda ----------

const NOME_DO_PEDIDO = {
  transporte: "Transporte",
  horario: "Horário",
  distancia: "Distância",
  outro: "Outro motivo",
  nao_veio: "Não veio",
  vaga_nao_serve: "Vaga não serve mais",
};

const clinicaDoPaciente = (pid) => rede.pacientes.find((p) => p.id === pid)?.clinica;

// Pedidos da clínica de origem escolhida; os que esperam vêm primeiro (o servidor já ordena).
const pedidosDaOrigem = () => pedidos.filter((pe) => !origem || clinicaDoPaciente(pe.paciente) === origem);
const aguardando = () => pedidosDaOrigem().filter((pe) => pe.situacao === "aguardando").length;

function itemPedido(pe) {
  const atendido = pe.situacao === "atendido";
  const li = novo("li", undefined, `item pedido${atendido ? " atendido" : ""}`);
  li.dataset.pedido = pe.id;
  li.tabIndex = -1;

  const quem = novo("div", undefined, "quem");
  quem.append(novo("span", `Paciente ${pe.paciente}`, "codigo"),
    atendido ? novo("span", "✓ Atendido", "etiqueta bom") : novo("span", "Aguardando", "etiqueta atraso"));
  if (pe.antigo) quem.append(novo("span", "Plano anterior", "etiqueta neutra"));

  // O que pediu, quem pediu, quando, e a sessão a que o pedido se refere
  const chegada = r?.porId[pe.clinica];
  const deQuem = pe.origem === "paciente"
    ? "Pedido pelo paciente, nas Dúvidas"
    : `${pe.motivo === "nao_veio" ? "Marcado" : "Pedido de troca"} pela clínica ${chegada?.nome ?? pe.clinica}${chegada ? `, em ${chegada.cidade}` : ""}`;
  // A sessão do plano da tela (pode ter mudado depois do pedido); sem ela, a do pedido.
  const naTela = r?.afetados.some((x) => x.id === pe.paciente) && detalhar(r, r.afetados.find((x) => x.id === pe.paciente));
  const vaga = naTela ? naTela.v && { clinica: naTela.c, hora: naTela.v.hora } : pe.hora !== null && { clinica: chegada, hora: pe.hora };
  const sessao = !vaga ? "Paciente sem vaga no plano"
    : `Sessão: ${vaga.clinica ? `${vaga.clinica.cidade}, ` : ""}${quando(vaga.hora, rel)}${vaga.clinica ? ` (clínica ${vaga.clinica.nome})` : ""}`;
  const caminho = novo("div", undefined, "caminho");
  caminho.append(
    novo("strong", NOME_DO_PEDIDO[pe.motivo] ?? pe.motivo),
    novo("span", `${deQuem} · ${horario(pe.criado_em)}`, "sub"),
    novo("span", sessao, "sub"),
  );

  const botoes = novo("div", undefined, "botoes");
  const p = r?.afetados.find((x) => x.id === pe.paciente);
  if (p && pe.motivo === "transporte") {
    // Incluir transporte: o plano é refeito contando o transporte; depois a coordenação aprova de novo.
    const incluido = r.transporteIncluido.has(p.id);
    if (incluido) {
      quem.append(novo("span", "Transporte incluído", "etiqueta prioridade"));
      const tirar = botao("Tirar transporte", "botao", () => mudarTransporte(pe, p, false));
      tirar.setAttribute("aria-label", `Tirar o transporte do paciente ${p.id}`);
      botoes.append(tirar);
    } else if (!p.transporte) {
      const incluir = botao("Incluir transporte", "botao", () => mudarTransporte(pe, p, true));
      incluir.setAttribute("aria-label", `Incluir transporte para o paciente ${p.id}`);
      botoes.append(incluir);
    } else {
      caminho.append(novo("span", "Já tem transporte no plano.", "sub"));
    }
  }
  if (p) {
    const trocar = botao("Trocar", "botao", () => abrirTroca(p));
    trocar.setAttribute("aria-label", `Trocar a vaga do paciente ${p.id}`);
    botoes.append(trocar);
  }
  if (!atendido) {
    const feito = botao("Atendido", "botao principal", () => atender(pe, feito));
    feito.setAttribute("aria-label", `Marcar o pedido do paciente ${pe.paciente} como atendido`);
    botoes.append(feito);
  }
  li.append(quem, caminho, botoes);

  if (avisoPedido?.id === pe.id) {
    const caixa = novo("div", undefined, "aviso-troca");
    caixa.setAttribute("role", "status");
    caixa.append(novo("span", avisoPedido.texto));
    if (avisoPedido.desfazer) caixa.append(botao("Desfazer", "botao", avisoPedido.desfazer));
    li.append(caixa);
  }
  return li;
}

// Inclui ou tira o transporte do paciente e refaz o plano. A mensagem fica dentro do pedido.
function mudarTransporte(pe, p, incluir, comDesfazer = true) {
  const antes = atrasadosAgora();
  const lista = new Set(cenario.transporte);
  if (incluir) lista.add(p.id); else lista.delete(p.id);
  cenario = { ...cenario, transporte: [...lista].sort() };
  salvarCenario(cenario);
  r = calcularTela(rede, cenario, rel, aprovado);

  const d = detalhar(r, r.afetados.find((x) => x.id === p.id));
  let texto = !incluir ? `Transporte tirado do paciente ${p.id}.`
    : d.v ? `Transporte incluído: o paciente ${p.id} sai de casa às ${horaMinuto(d.saida)} para ${onde(d.v)}.`
    : `Transporte incluído, mas o paciente ${p.id} ficou sem vaga. Use Trocar.`;
  const depois = atrasadosAgora();
  texto += ` Atrasados no plano: ${antes === depois ? `continuam ${depois}` : `${antes} → ${depois}`}.`;
  if (!mesmoPlano(r, cenario, aprovado)) texto += " Aprove o plano de novo na tela Rede para avisar o paciente.";
  avisoPedido = { id: pe.id, texto, desfazer: comDesfazer ? () => mudarTransporte(pe, p, !incluir, false) : null };
  desenhar();
  document.querySelector(`[data-pedido="${pe.id}"]`)?.focus({ preventScroll: true });
}

async function atender(pe, b) {
  b.disabled = true;
  b.textContent = "Salvando…";
  const resposta = await marcarAtendido(pe.id);
  if (resposta.erro) {
    avisoPedido = { id: pe.id, texto: `✕ ${resposta.erro}` };
  } else {
    pe.situacao = "atendido";
    avisoPedido = { id: pe.id, texto: `✓ Pedido do paciente ${pe.paciente} marcado como atendido.` };
  }
  desenhar();
  document.querySelector(`[data-pedido="${pe.id}"]`)?.focus({ preventScroll: true });
}

async function carregarPedidos() {
  const resposta = await pedidosDeAjuda();
  pedidos = resposta.pedidos ?? [];
  erroPedidos = resposta.erro ?? "";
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
  const [quem, para] = frase();
  $("frase").textContent = quem;
  $("frase-sub").textContent = para;
  // Número grande em cima e o nome embaixo; vermelho só quando há gente atrasada ou sem vaga.
  const indicador = (n, nome, classe = "") => {
    const grupo = novo("div", undefined, classe);
    grupo.append(novo("dt", nome), novo("dd", String(n)));
    return grupo;
  };
  $("resumo").replaceChildren(
    indicador(m.afetados - m.atrasados, "no prazo", "bom"),
    indicador(atrasadosAgora(), "atrasados", atrasadosAgora() ? "ruim" : ""),
    indicador(m.semVaga, "sem vaga", m.semVaga ? "ruim" : ""),
    indicador(r.afetados.filter((p) => p.transporte).length, "precisam de transporte"),
  );

  desenharOrigens();
  const todos = daOrigem();
  const nomes = { todos: "Todos", atrasados: "Atrasados", transporte: "Com transporte", pedidos: "Pedidos de ajuda" };
  for (const b of document.querySelectorAll("[data-aba]")) {
    const n = b.dataset.aba === "pedidos" ? aguardando() : todos.filter(FILTROS[b.dataset.aba]).length;
    // Atrasados em vermelho; pedidos esperando em negrito.
    const destaque = n > 0 && b.dataset.aba === "atrasados" ? " ruim" : n > 0 && b.dataset.aba === "pedidos" ? " forte" : "";
    b.replaceChildren(nomes[b.dataset.aba], novo("span", `(${n})`, `conta-aba${destaque}`));
    b.setAttribute("aria-pressed", String(b.dataset.aba === aba));
  }

  const ehPedidos = aba === "pedidos";
  const lista = ehPedidos ? pedidosDaOrigem() : todos.filter(FILTROS[aba]);
  $("pedidos-aviso").hidden = !ehPedidos || (Boolean(lista.length) && !erroPedidos);
  $("pedidos-aviso").textContent = erroPedidos || "Nenhum pedido de ajuda.";
  const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
  pagina = Math.min(pagina, paginas - 1);
  const inicio = pagina * POR_PAGINA;
  const mostrados = lista.slice(inicio, inicio + POR_PAGINA);

  $("lista").replaceChildren(...mostrados.map(ehPedidos ? itemPedido : item));
  $("contagem").textContent = lista.length ? `${inicio + 1} a ${inicio + mostrados.length} de ${lista.length}` : ehPedidos ? "" : "Nenhum paciente nesta aba";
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
    b.addEventListener("click", async () => {
      aba = b.dataset.aba; pagina = 0; aviso = null; avisoPedido = null;
      if (aba === "pedidos") await carregarPedidos(); // traz os pedidos novos
      desenhar();
    });
  }
  $("anterior").addEventListener("click", () => { pagina--; aviso = null; avisoPedido = null; desenhar(); });
  $("seguinte").addEventListener("click", () => { pagina++; aviso = null; avisoPedido = null; desenhar(); });
  $("troca").addEventListener("close", fecharTroca);
  [aprovado] = await Promise.all([planoAprovado(), carregarPedidos()]);
  const doAprovado = abaNova && cenarioDoAprovado(rede, aprovado, rel);
  if (doAprovado) { cenario = doAprovado; salvarCenario(cenario); }
  r = calcularTela(rede, cenario, rel, aprovado);
  desenhar();
}

iniciar();
