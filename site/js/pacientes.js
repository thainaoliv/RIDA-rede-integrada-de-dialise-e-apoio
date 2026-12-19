// Tela Pacientes (ESPECIFICACAO 4.3): de onde cada paciente vem, para onde vai e a opção de trocar a vaga.
import { lerCenario, salvarCenario, calcular, detalhar, opcoesDeTroca, sessoes } from "./cenario.js";
import { quando, horaMinuto, semana } from "./tela.js";

const $ = (id) => document.getElementById(id);
const POR_PAGINA = 10;

let rede;
let cenario = lerCenario();
let r; // plano calculado
let aba = "todos";
let origem = null; // clínica de origem escolhida (só quando há mais de uma parada)
let pagina = 0;
let emTroca; // paciente da janela de troca

function novo(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

const plural = (n, um, varios) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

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

// "A clínica Ipê, em Santos, parou por 3 dias. Os 59 pacientes dela vão para 7 clínicas."
function frase() {
  const paradas = rede.clinicas.filter((c) => cenario.paradas.includes(c.id));
  const varias = paradas.length > 1;
  const tempo = cenario.duracao === "hoje" ? "só hoje" : "por 3 dias";
  const quem = varias
    ? `As clínicas ${paradas.map((c) => `${c.nome} (${c.cidade})`).join(", ").replace(/, ([^,]*)$/, " e $1")} pararam ${tempo}.`
    : `A clínica ${paradas[0].nome}, em ${paradas[0].cidade}, parou ${tempo}.`;
  const m = r.medida;
  const destinos = Object.keys(r.recebem).length;
  let para = `Os ${m.afetados} pacientes ${varias ? "delas" : "dela"} vão para ${plural(destinos, "clínica", "clínicas")}.`;
  if (m.semVaga) para = `${m.afetados - m.semVaga} dos ${m.afetados} pacientes vão para ${plural(destinos, "clínica", "clínicas")}. ${plural(m.semVaga, "ficou", "ficaram")} sem vaga.`;
  return `${quem} ${para}`;
}

function item(d) {
  const { p, v, c, av, excesso } = d;
  const li = novo("li", undefined, v ? "item" : "item semvaga");
  const casa = r.porId[p.clinica];

  // Quem é: código, marcas e situação
  const quem = novo("div", undefined, "quem");
  quem.append(novo("span", `Paciente ${p.id}`, "codigo"));
  if (!v) quem.append(novo("span", "✕ Sem vaga", "etiqueta atraso"));
  else if (excesso > 0) quem.append(novo("span", `✕ Atrasa ${excesso} h`, "etiqueta atraso"));
  else quem.append(novo("span", "✓ No prazo", "etiqueta ok"));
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
    para.append(novo("strong", `${c.cidade}, ${quando(v.hora)}`), novo("span", `Clínica ${c.nome}`, "sub"));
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
  sem.append(semana(sessoes(p, v)));

  const b = novo("button", "Trocar", "botao");
  b.type = "button";
  b.setAttribute("aria-label", `Trocar a vaga do paciente ${p.id}`);
  b.addEventListener("click", () => abrirTroca(p));

  li.append(quem, caminho, sem, b);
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
    const b = novo("button", `${nome}: ${n}`, "alternar");
    b.type = "button";
    b.setAttribute("aria-pressed", String(origem === id));
    b.addEventListener("click", () => { origem = id; pagina = 0; desenhar(); });
    caixa.append(b);
  }
}

function desenhar() {
  r = calcular(rede, cenario);
  $("vazio").hidden = Boolean(r);
  $("conteudo").hidden = !r;
  if (!r) return;

  const m = r.medida;
  $("frase").textContent = frase();
  $("resumo").replaceChildren(
    novo("span", `${m.afetados - m.atrasados} no prazo`),
    novo("span", `${m.atrasados - m.semVaga} atrasados`, m.atrasados - m.semVaga ? "ruim" : ""),
    novo("span", `${m.semVaga} sem vaga`, m.semVaga ? "ruim" : ""),
    novo("span", `${r.afetados.filter((p) => p.transporte).length} precisam de transporte`),
  );

  desenharOrigens();
  const daOrigem = ordenar(r.afetados.filter((p) => !origem || p.clinica === origem).map((p) => detalhar(r, p)));
  const nomes = { todos: "Todos", atrasados: "Atrasados", transporte: "Com transporte" };
  for (const b of document.querySelectorAll("[data-aba]")) {
    b.textContent = `${nomes[b.dataset.aba]} (${daOrigem.filter(FILTROS[b.dataset.aba]).length})`;
    b.setAttribute("aria-pressed", String(b.dataset.aba === aba));
  }

  const lista = daOrigem.filter(FILTROS[aba]);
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

function abrirTroca(p) {
  emTroca = p;
  const d = detalhar(r, p);
  const opcoes = opcoesDeTroca(r, p);
  $("troca-titulo").textContent = `Trocar a vaga do paciente ${p.id}`;
  $("troca-atual").textContent = d.v
    ? `Vaga atual: ${d.c.cidade}, ${quando(d.v.hora)}, clínica ${d.c.nome}. ${Math.round(d.av.viagem)} min de viagem.`
    : "Este paciente está sem vaga.";

  // Cada opção diz quanto muda a viagem em relação à vaga atual.
  const diferenca = (o) => {
    if (!d.v) return "";
    const dm = Math.round(o.av.viagem) - Math.round(d.av.viagem);
    return dm === 0 ? " (igual)" : ` (${dm > 0 ? "+" : "−"}${Math.abs(dm)} min)`;
  };
  $("troca-opcoes").replaceChildren(
    ...opcoes.map((o) => {
      const texto = `${o.c.cidade}, ${quando(o.v.hora)} · ${Math.round(o.av.viagem)} min de viagem${diferenca(o)} · ${o.excesso > 0 ? `atrasa ${o.excesso} h` : "no prazo"}`;
      const opt = novo("option", texto);
      opt.value = o.v.id;
      return opt;
    }),
  );
  $("troca-campo").hidden = !opcoes.length;
  $("troca-confirmar").hidden = !opcoes.length;
  $("troca-nenhuma").hidden = opcoes.length > 0;
  $("troca").showModal();
}

function fecharTroca() {
  if ($("troca").returnValue === "trocar" && emTroca && $("troca-opcoes").value) {
    cenario = { ...cenario, trocas: { ...cenario.trocas, [emTroca.id]: $("troca-opcoes").value } };
    salvarCenario(cenario);
    desenhar();
  }
  $("troca").returnValue = "";
  emTroca = null;
}

// ---------- Início ----------

async function iniciar() {
  try {
    const resposta = await fetch("dados/rede.json");
    if (!resposta.ok) throw new Error(resposta.status);
    rede = await resposta.json();
  } catch {
    $("erro").hidden = false;
    return;
  }
  for (const b of document.querySelectorAll("[data-aba]")) {
    b.addEventListener("click", () => {
      aba = b.dataset.aba;
      pagina = 0;
      desenhar();
    });
  }
  $("anterior").addEventListener("click", () => { pagina--; desenhar(); });
  $("seguinte").addEventListener("click", () => { pagina++; desenhar(); });
  $("troca").addEventListener("close", fecharTroca);
  desenhar();
}

iniciar();
