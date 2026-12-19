import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { montarParada, planoGrupo, planoFila, medir, turnosExtras, avaliar, saida } from "../site/js/calculo.js";

const ler = (c) => JSON.parse(fs.readFileSync(new URL(c, import.meta.url), "utf8"));
const rede = ler("../site/dados/rede.json");
const AGORA = 250; // quinta, 10h
const perto = { id: "c1", x: 0, y: 0 };
const paciente = (id, ultima, mais = {}) => ({ id, x: 1, y: 0, ultima, ...mais });

test("B, que precisa ir hoje, fica com a vaga de hoje", () => {
  const p = [paciente("A", 230), paciente("B", 190)];
  const v = [{ id: "hoje", clinica: "c1", hora: 256 }, { id: "amanha", clinica: "c1", hora: 280 }];
  assert.deepEqual(planoGrupo(p, v, [perto], AGORA), { A: "amanha", B: "hoje" });
});

test("prioridade marcada pela equipe vence quando so ha uma vaga a tempo", () => {
  const p = [paciente("A", 200), paciente("B", 200, { prioridade: true })];
  const v = [{ id: "hoje", clinica: "c1", hora: 256 }, { id: "depois", clinica: "c1", hora: 300 }];
  assert.equal(planoGrupo(p, v, [perto], AGORA).B, "hoje");
});

test("quem ja passou do prazo nao fica para o fim da fila", () => {
  const p = [paciente("A", 200), paciente("B", 130, { vencido: true })];
  const v = [{ id: "hoje", clinica: "c1", hora: 256 }, { id: "depois", clinica: "c1", hora: 342 }];
  assert.equal(planoGrupo(p, v, [perto], AGORA).B, "hoje");
});

test("sem tempo de buscar o paciente, a vaga nao serve", () => {
  const longe = { id: "c1", x: 41, y: 0 }; // 40 km: 96 min de viagem
  const v = { id: "v", clinica: "c1", hora: 253 }; // faltam 3 h
  assert.equal(avaliar(paciente("A", 200), v, longe, AGORA).serve, true);
  assert.equal(avaliar(paciente("A", 200, { transporte: true }), v, longe, AGORA).serve, false);
  assert.equal(saida(v, 96), 253 * 60 - 30 - 96);
});

test("quem ficou sem vaga aparece, nunca some", () => {
  const p = [1, 2, 3].map((i) => paciente("P" + i, 200));
  const v = [{ id: "v", clinica: "c1", hora: 256 }];
  assert.equal(medir(planoGrupo(p, v, [perto], AGORA), p, v, [perto], AGORA).semVaga, 2);
});

test("sem pacientes ou sem vagas, nada quebra", () => {
  assert.deepEqual(planoGrupo([], [], [perto], AGORA), {});
  assert.deepEqual(planoGrupo([paciente("A", 200)], [], [perto], AGORA), { A: null });
});

test("todas as paradas de uma ou duas clinicas geram planos validos", () => {
  const ids = rede.clinicas.map((c) => c.id);
  const grupos = ids.flatMap((a, i) => [[a], ...ids.slice(i + 1).map((b) => [a, b])]);
  for (const paradas of grupos) {
    const { afetados, vagas } = montarParada(rede, paradas, AGORA, 72);
    const plano = planoGrupo(afetados, vagas, rede.clinicas, AGORA);
    assert.deepEqual(medir(plano, afetados, vagas, rede.clinicas, AGORA).erros, [], paradas.join("+"));
    assert.ok(vagas.every((v) => !paradas.includes(v.clinica)));
  }
});

test("turno extra nunca piora o plano", () => {
  const { afetados, vagas } = montarParada(rede, ["ipe"], AGORA, 72);
  const base = medir(planoGrupo(afetados, vagas, rede.clinicas, AGORA), afetados, vagas, rede.clinicas, AGORA);
  const [melhor] = turnosExtras(afetados, vagas, rede.clinicas, ["ipe"], AGORA);
  assert.ok(melhor.medida.custo <= base.custo);
});

test("desafio: numeros conferidos", () => {
  const d = ler("../site/dados/desafio.json");
  const a = [d.pacientes, d.vagas, d.clinicas, d.agora];
  const n = (plano) => medir(plano, ...a).atrasados;
  assert.deepEqual([n(planoGrupo(...a)), n(planoFila("perto", ...a)), n(planoFila("primeira", ...a)), n(planoFila("espera", ...a))], [1, 5, 7, 4]);
});

test("JavaScript e Python chegam ao mesmo resultado", () => {
  for (const c of ler("./casos-python.json")) {
    const { afetados: p, vagas: v } = montarParada(c.rede, c.paradas, c.agora, c.duracao);
    assert.equal(p.length, c.afetados);
    assert.equal(v.length, c.vagas);
    const k = c.rede.clinicas;
    for (const [modo, custo] of Object.entries(c.custo)) {
      const r = medir(planoGrupo(p, v, k, c.agora, modo), p, v, k, c.agora, modo);
      assert.ok(Math.abs(r.custo - custo) < 1e-3, `${modo}: ${r.custo} e ${custo}`);
    }
    for (const [m, n] of Object.entries(c.atrasados)) assert.equal(medir(planoFila(m, p, v, k, c.agora), p, v, k, c.agora).atrasados, n);
  }
});
