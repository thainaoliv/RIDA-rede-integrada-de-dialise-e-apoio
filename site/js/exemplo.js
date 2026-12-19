// Exemplo (ESPECIFICACAO 4.1): o sistema monta sozinho o plano dos 10 pacientes e mostra o resultado.
// Os números vêm sempre de calculo.js. Nada aqui é escolhido à mão.
import { avaliar, planoGrupo, medir } from "./calculo.js";
import { REGRAS } from "./regras.js";
import { quando, semana } from "./tela.js";

const $ = (id) => document.getElementById(id);
const atrasados = (n) => (n === 1 ? "1 atrasado" : `${n} atrasados`);

function novo(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

function celula(rotulo, classe) {
  const td = novo("td", undefined, classe);
  td.dataset.rotulo = rotulo; // no celular, aparece em cima do valor
  return td;
}

function mostrar(d) {
  const a = [d.pacientes, d.vagas, d.clinicas, d.agora];
  const plano = planoGrupo(...a);
  const r = medir(plano, ...a);

  // Resumo
  $("n-pacientes").textContent = r.afetados;
  $("n-prazo").textContent = r.afetados - r.atrasados;
  $("n-atrasados").textContent = r.atrasados - r.semVaga; // medir conta quem ficou sem vaga como atrasado
  $("n-semvaga").textContent = r.semVaga;

  // Uma linha por paciente, com o que o cálculo decidiu
  const linhas = d.pacientes.map((p) => {
    const v = d.vagas.find((x) => x.id === plano[p.id]);
    const c = v && d.clinicas.find((x) => x.id === v.clinica);
    const av = v && avaliar(p, v, c, d.agora);
    const excesso = v ? Math.max(0, av.espera - REGRAS.limiteHoras) : null;
    return { p, v, c, av, excesso };
  });
  // Quem atrasa ou ficou sem vaga vem primeiro; depois, pelo horário da nova vaga.
  const peso = (l) => (!l.v ? 0 : l.excesso > 0 ? 1 : 2);
  linhas.sort((x, y) => peso(x) - peso(y) || (x.v?.hora ?? 0) - (y.v?.hora ?? 0));

  const corpo = $("linhas");
  corpo.replaceChildren();
  for (const { p, v, c, av, excesso } of linhas) {
    const tr = novo("tr");

    const th = novo("th", p.id);
    th.scope = "row";

    const tdSemana = celula("Semana", "col-semana");
    tdSemana.append(semana([{ hora: p.ultima, estado: "feita" }, v ? { hora: v.hora, estado: "nova" } : { hora: d.agora, estado: "semvaga" }]));

    const tdPrazo = celula("Prazo");
    tdPrazo.textContent = quando(p.ultima + REGRAS.limiteHoras);

    const tdVaga = celula("Nova vaga");
    const tdKm = celula("Distância");
    if (v) {
      tdVaga.append(novo("strong", quando(v.hora)), novo("span", `Clínica ${c.nome}, ${c.cidade}`, "sub"));
      tdKm.textContent = `${Math.round(av.km)} km`;
    } else {
      tdVaga.textContent = "Nenhuma vaga serve";
      tdKm.textContent = "—";
    }

    const tdSituacao = celula("Situação", "col-situacao");
    if (!v) tdSituacao.append(novo("span", "✕ Sem vaga", "etiqueta atraso"));
    else if (excesso > 0) tdSituacao.append(novo("span", `✕ Atrasa ${excesso} h`, "etiqueta atraso"));
    else tdSituacao.append(novo("span", "✓ No prazo", "etiqueta ok"));

    tr.append(th, tdSemana, tdPrazo, tdVaga, tdKm, tdSituacao);
    corpo.append(tr);
  }

  // Explicação, só se alguém atrasou
  const atraso = r.atrasados - r.semVaga;
  if (atraso > 0) {
    $("porque").textContent = `Por que ${atrasados(atraso)}?`;
    $("explica").hidden = false;
  }
  $("plano").hidden = false;
}

async function iniciar() {
  try {
    const resposta = await fetch("dados/desafio.json");
    if (!resposta.ok) throw new Error(resposta.status);
    mostrar(await resposta.json());
  } catch {
    $("erro").hidden = false;
  }
}

iniciar();
