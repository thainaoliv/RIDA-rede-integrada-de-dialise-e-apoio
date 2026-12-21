import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { calcular as calcularAgora, detalhar, opcoesDeTroca, sessoes, descrever as descreverAgora, vazio as vazioAgora } from "../site/js/cenario.js";
import { relogio } from "../site/js/tempo.js";

const rede = JSON.parse(fs.readFileSync(new URL("../site/dados/rede.json", import.meta.url), "utf8"));
// Relógio fixo: quinta-feira, 17/12/2026, 10h. É o "agora" da especificação (hora 250 do cálculo).
const REL = relogio(new Date(2026, 11, 17, 10));
const calcular = (rede, cenario) => calcularAgora(rede, cenario, REL);
const descrever = (rede, cenario) => descreverAgora(rede, cenario, REL);
const vazio = () => vazioAgora(REL);
const santos = (mais = {}) => ({ ...vazio(), paradas: ["ipe"], ...mais });
const soHoje = { de: "2026-12-17", ate: "2026-12-17" };

test("Santos parada por 3 dias: 59 pacientes, 54 no prazo e 5 atrasados", () => {
  const { medida } = calcular(rede, santos());
  assert.equal(medida.afetados, 59);
  assert.equal(medida.afetados - medida.atrasados, 54);
  assert.equal(medida.atrasados, 5);
  assert.equal(medida.semVaga, 0);
  assert.deepEqual(medida.erros, []);
});

test("Santos e Cubatão por 3 dias: turno extra no Guarujá derruba os atrasados de 49 para 43", () => {
  const cenario = santos({ paradas: ["ipe", "pitanga"] });
  const r = calcular(rede, cenario);
  assert.equal(r.semExtra.atrasados, 49);
  assert.equal(r.extra.clinica, "manaca");
  assert.equal(r.extra.hora, 261); // quinta, 21h
  assert.equal(calcular(rede, { ...cenario, extra: true }).medida.atrasados, 43);
});

test("sem melhora, o turno extra não é oferecido", () => {
  assert.equal(calcular(rede, santos()).extra, null);
  assert.equal(calcular(rede, santos(soHoje)).extra, null);
});

test("Peruíbe faz parte da rede", () => {
  assert.ok(rede.clinicas.some((c) => c.cidade === "Peruíbe"));
  assert.equal(rede.clinicas.length, 9);
});

test("troca feita pela equipe entra no plano e os números são refeitos", () => {
  const r = calcular(rede, santos());
  const p = r.afetados.find((x) => !detalhar(r, x).atrasado);
  const [melhor] = opcoesDeTroca(r, p);
  const depois = calcular(rede, santos({ trocas: { [p.id]: melhor.v.id } }));
  assert.equal(depois.plano[p.id], melhor.v.id);
  assert.ok(depois.trocadas.has(p.id));
  assert.deepEqual(depois.medida.erros, []);
});

test("opções de troca: no máximo 6, sem horário repetido, no prazo primeiro", () => {
  const r = calcular(rede, santos());
  for (const p of r.afetados) {
    const ops = opcoesDeTroca(r, p);
    assert.ok(ops.length <= 6);
    const chaves = ops.map((o) => `${o.v.clinica}-${o.v.hora}`);
    assert.equal(new Set(chaves).size, chaves.length, p.id);
    assert.ok(!chaves.includes(`${r.vagaPorId[r.plano[p.id]]?.clinica}-${r.vagaPorId[r.plano[p.id]]?.hora}`));
    assert.deepEqual(ops.map((o) => o.excesso), [...ops.map((o) => o.excesso)].sort((a, b) => a - b));
  }
});

test("troca para vaga já ocupada é ignorada", () => {
  const r = calcular(rede, santos());
  const [a, b] = r.afetados;
  const depois = calcular(rede, santos({ trocas: { [a.id]: r.plano[b.id] } }));
  assert.equal(depois.plano[a.id], r.plano[a.id]);
});

test("semana do paciente: quem faltou aparece com falta", () => {
  const r = calcular(rede, santos());
  const p = r.afetados.find((x) => x.faltou);
  assert.equal(sessoes(r, p, r.vagaPorId[r.plano[p.id]])[0].estado, "faltou");
});

test("descrever o cenário", () => {
  assert.equal(descrever(rede, santos()), "Santos com interrupção de 17/12 a 19/12");
  assert.equal(descrever(rede, santos({ paradas: ["ipe", "pitanga"], ...soHoje })), "Santos e Cubatão com interrupção hoje");
  assert.equal(descrever(rede, santos({ de: "2026-12-18", ate: "2026-12-18" })), "Santos com interrupção em 18/12");
  assert.equal(descrever(rede, { paradas: ["ipe"] }), "Santos com interrupção"); // plano antigo, sem datas
});

test("o padrão é 3 dias a partir de hoje, como antes", () => {
  const r = calcular(rede, santos());
  assert.equal(r.inicio, 250); // começa agora: quinta, 10h
  assert.equal(r.inicio + r.duracao, 312); // até a meia-noite de sábado
});

test("só hoje: 22 pacientes de Santos têm sessão até a meia-noite", () => {
  assert.equal(calcular(rede, santos(soHoje)).medida.afetados, 22);
});

test("parada que começa amanhã: hoje tudo funciona normal", () => {
  const r = calcular(rede, santos({ de: "2026-12-18", ate: "2026-12-18" })); // só sexta
  assert.equal(r.inicio, 264); // sexta, 0h
  assert.ok(r.afetados.length > 0);
  for (const p of r.afetados) {
    assert.ok(p.perdida >= 264 && p.perdida < 288, p.id); // perde só a sessão de sexta
    assert.equal(Math.floor(p.perdida / 24) % 7, 4);
  }
  // quem tem sessão quinta à tarde faz na própria clínica: a "última" é a de hoje
  const quinta = r.afetados.filter((p) => p.ultima >= 250 && p.ultima < 264 && !p.faltou);
  for (const p of quinta) assert.equal(sessoes(r, p, null)[0].estado, "marcada");
  for (const v of r.vagas) assert.ok(v.hora > 264);
});

test("parada só no domingo: ninguém afetado, porque não há sessão", () => {
  const r = calcular(rede, santos({ de: "2026-12-20", ate: "2026-12-20" }));
  assert.equal(r.medida.afetados, 0);
});

test("datas fora do limite não calculam nada", () => {
  assert.equal(calcular(rede, santos({ de: "2026-12-16", ate: "2026-12-17" })), null); // antes de hoje
  assert.equal(calcular(rede, santos({ de: "2026-12-21", ate: "2026-12-21" })), null); // começa em 4 dias
  assert.equal(calcular(rede, santos({ de: "2026-12-18", ate: "2026-12-21" })), null); // 4 dias de parada
  assert.equal(calcular(rede, santos({ de: "2026-12-19", ate: "2026-12-18" })), null); // fim antes do início
  assert.equal(calcular(rede, santos({ de: "2026-02-31", ate: "2026-02-31" })), null); // data que não existe
  assert.ok(calcular(rede, santos({ de: "2026-12-20", ate: "2026-12-22" }))); // começa em 3 dias, dura 3
});

test("nada parado, nada calculado", () => {
  assert.equal(calcular(rede, vazio()), null);
});

// ---------- Plano aprovado fica congelado ----------
import { calcularTela, sessoesDoPlano, mesmoPlano } from "../site/js/cenario.js";

// O que api/plano.php devolve depois de aprovar o plano r.
const aprovar = (r, cenario) => ({
  paradas: cenario.paradas, de: cenario.de, ate: cenario.ate, motivo: cenario.motivo, motivo_texto: null,
  inicio: r.inicio,
  sessoes: Object.fromEntries(Object.entries(sessoesDoPlano(r)).map(([pid, s]) => [pid, s ?? { clinica: null, hora: null }])),
});

test("plano aprovado continua igual 1 hora depois (antes, o botão Ver como paciente sumia)", () => {
  const cenario = santos({ motivo: "agua" });
  const aprovado = aprovar(calcular(rede, cenario), cenario);
  const depois = relogio(new Date(2026, 11, 17, 11, 5));
  assert.equal(mesmoPlano(calcularAgora(rede, cenario, depois), cenario, aprovado), false); // refeito agora, muda
  const r = calcularTela(rede, cenario, depois, aprovado);
  assert.ok(mesmoPlano(r, cenario, aprovado));
  assert.equal(r.inicio, 250);
});

test("plano aprovado continua valendo no dia seguinte, com a parada em andamento", () => {
  const cenario = santos({ motivo: "agua" });
  const aprovado = aprovar(calcular(rede, cenario), cenario);
  const amanha = relogio(new Date(2026, 11, 18, 9));
  assert.equal(calcularAgora(rede, cenario, amanha), null); // começou ontem: não dá para montar de novo
  assert.ok(mesmoPlano(calcularTela(rede, cenario, amanha, aprovado), cenario, aprovado));
});

test("mudou o motivo ou as datas: o plano volta a ser feito com a hora atual", () => {
  const cenario = santos({ motivo: "agua" });
  const aprovado = aprovar(calcular(rede, cenario), cenario);
  const depois = relogio(new Date(2026, 11, 17, 11, 5));
  assert.equal(calcularTela(rede, { ...cenario, motivo: "obra" }, depois, aprovado).inicio, 252);
  assert.equal(calcularTela(rede, { ...cenario, ate: "2026-12-18" }, depois, aprovado).inicio, 252);
});

// ---------- Transporte incluído pela coordenação ----------
import { transporteDoPlano } from "../site/js/cenario.js";

test("incluir transporte: o paciente ganha hora de saída e a rede original não muda", () => {
  const r0 = calcular(rede, santos());
  const p = r0.afetados.find((x) => !x.transporte && r0.plano[x.id]);
  assert.equal(detalhar(r0, p).saida, null);

  const r = calcular(rede, santos({ transporte: [p.id] }));
  const d = detalhar(r, r.afetados.find((x) => x.id === p.id));
  assert.ok(d.transporteIncluido);
  assert.equal(typeof d.saida, "number");
  assert.ok(d.saida < d.v.hora * 60);
  assert.ok(d.saida >= r.inicio * 60 + 59); // há pelo menos 60 minutos, desde o início, para conseguir o transporte
  assert.deepEqual(transporteDoPlano(r), [p.id]);
  assert.equal(rede.pacientes.find((x) => x.id === p.id).transporte, false);
  assert.deepEqual(calcular(rede, santos({ transporte: [p.id] })).medida.erros, []);
});

test("incluir transporte só vale para paciente afetado e que ainda não tinha", () => {
  const r0 = calcular(rede, santos());
  const jaTem = r0.afetados.find((x) => x.transporte);
  const deFora = rede.pacientes.find((x) => x.clinica !== "ipe");
  const r = calcular(rede, santos({ transporte: [jaTem.id, deFora.id] }));
  assert.deepEqual(transporteDoPlano(r), []);
});

test("o plano aprovado guarda o transporte incluído: sem ele, não é o mesmo plano", () => {
  const p = calcular(rede, santos()).afetados.find((x) => !x.transporte);
  const cenario = santos({ motivo: "agua", transporte: [p.id] });
  const r = calcular(rede, cenario);
  const aprovado = aprovar(r, cenario);
  assert.equal(mesmoPlano(r, cenario, aprovado), false); // aprovado sem a lista de transporte
  assert.ok(mesmoPlano(r, cenario, { ...aprovado, transporte: [p.id] }));
  assert.equal(mesmoPlano(calcular(rede, { ...cenario, transporte: [] }), { ...cenario, transporte: [] }, { ...aprovado, transporte: [p.id] }), false);
});

// ---------- Abrir o plano aprovado (depois de Sair ou em outra aba) ----------
import { cenarioDoAprovado, opcoesDeTroca as opcoes } from "../site/js/cenario.js";

test("o plano aprovado volta com parada, datas, motivo, transporte e trocas", () => {
  const p = calcular(rede, santos()).afetados.find((x) => !x.transporte);
  let cenario = santos({ motivo: "outro", motivoTexto: "Reforma", transporte: [p.id] });
  const r0 = calcular(rede, cenario);
  const q = r0.afetados.find((x) => r0.plano[x.id] && opcoes(r0, x).length);
  cenario = { ...cenario, trocas: { [q.id]: opcoes(r0, q)[0].v.id } };
  const r = calcular(rede, cenario);
  const aprovado = { ...aprovar(r, cenario), motivo_texto: "Reforma", transporte: transporteDoPlano(r), turno_extra: null };

  const depois = relogio(new Date(2026, 11, 17, 15)); // 5 horas depois, em outra aba
  const volta = cenarioDoAprovado(rede, aprovado, depois);
  assert.deepEqual([volta.paradas, volta.de, volta.ate, volta.motivo, volta.motivoTexto, volta.transporte],
    [["ipe"], "2026-12-17", "2026-12-19", "outro", "Reforma", [p.id]]);
  assert.deepEqual(Object.keys(volta.trocas), [q.id]);
  assert.ok(mesmoPlano(calcularTela(rede, volta, depois, aprovado), volta, aprovado));
});

test("parada que já acabou não volta", () => {
  const cenario = santos({ motivo: "agua" });
  const aprovado = aprovar(calcular(rede, cenario), cenario);
  assert.equal(cenarioDoAprovado(rede, aprovado, relogio(new Date(2026, 11, 20, 9))), null);
  assert.equal(cenarioDoAprovado(rede, null, REL), null);
});

// ---------- Parada informada pela clínica ----------
import { paradasPendentes, cenarioDaInformada } from "../site/js/cenario.js";

const informada = { clinica: "cedro", de: "2026-12-18", ate: "2026-12-19", motivo: "outro", motivo_texto: "Reforma elétrica" };

test("parada informada fica pendente até um plano aprovado cobrir a clínica, ou até acabar", () => {
  assert.equal(paradasPendentes([informada], null, REL).length, 1);
  const outraClinica = { paradas: ["ipe"], de: "2026-12-18", ate: "2026-12-19" };
  assert.equal(paradasPendentes([informada], outraClinica, REL).length, 1);
  const cobre = { paradas: ["cedro"], de: "2026-12-19", ate: "2026-12-21" };
  assert.equal(paradasPendentes([informada], cobre, REL).length, 0);
  assert.equal(paradasPendentes([informada], null, relogio(new Date(2026, 11, 20, 9))).length, 0);
});

test("a clínica informa de novo: a mais recente substitui a anterior (Rede e Avisos mostram só uma)", () => {
  const ate19 = { ...informada, id: 1 };
  const soHoje = { ...informada, id: 2, de: "2026-12-17", ate: "2026-12-17" };
  const outra = { ...informada, id: 3, clinica: "ipe" };
  const pendentes = paradasPendentes([outra, soHoje, ate19], null, REL);
  assert.deepEqual(pendentes.map((i) => i.id), [3, 2]);
});

test("clínica corrige depois da aprovação: a correção volta a pedir plano", () => {
  const aprovado = { paradas: ["cedro"], de: "2026-12-17", ate: "2026-12-19", aprovado_em: 100 };
  const antes = { ...informada, id: 1, de: "2026-12-17", ate: "2026-12-19", informada_em: 50 };
  assert.equal(paradasPendentes([antes], aprovado, REL).length, 0); // o plano já cobre
  const soHoje = { ...informada, id: 2, de: "2026-12-17", ate: "2026-12-17", informada_em: 150 };
  assert.deepEqual(paradasPendentes([soHoje, antes], aprovado, REL).map((i) => i.id), [2]);
  const mesmasDatas = { ...antes, id: 3, informada_em: 150 };
  assert.equal(paradasPendentes([mesmasDatas], aprovado, REL).length, 0); // nada mudou
});

test("Preparar plano marca a clínica, as datas e o motivo; parada já começada conta de hoje", () => {
  const c = cenarioDaInformada(informada, REL);
  assert.deepEqual([c.paradas, c.de, c.ate, c.motivo, c.motivoTexto], [["cedro"], "2026-12-18", "2026-12-19", "outro", "Reforma elétrica"]);
  assert.equal(cenarioDaInformada({ ...informada, de: "2026-12-16" }, REL).de, "2026-12-17");
  assert.ok(calcular(rede, c));
});
