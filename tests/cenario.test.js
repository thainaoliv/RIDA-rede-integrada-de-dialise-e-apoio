import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { calcular, detalhar, opcoesDeTroca, sessoes, descrever, vazio } from "../site/js/cenario.js";

const rede = JSON.parse(fs.readFileSync(new URL("../site/dados/rede.json", import.meta.url), "utf8"));
const santos = (mais = {}) => ({ ...vazio(), paradas: ["ipe"], ...mais });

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
  assert.equal(calcular(rede, santos({ duracao: "hoje" })).extra, null);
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
  assert.equal(sessoes(p, r.vagaPorId[r.plano[p.id]])[0].estado, "faltou");
});

test("descrever o cenário", () => {
  assert.equal(descrever(rede, santos()), "Santos parada por 3 dias");
  assert.equal(descrever(rede, santos({ paradas: ["ipe", "pitanga"], duracao: "hoje" })), "Santos e Cubatão paradas só hoje");
});

test("nada parado, nada calculado", () => {
  assert.equal(calcular(rede, vazio()), null);
});
