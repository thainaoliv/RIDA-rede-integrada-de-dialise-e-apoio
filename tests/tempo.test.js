import test from "node:test";
import assert from "node:assert/strict";
import { relogio, somarDias, erroNasDatas, periodo, diaMes } from "../site/js/tempo.js";
import { quando } from "../site/js/tela.js";

test("relógio: quinta, 17/12/2026, 10h é a hora 250, como na especificação", () => {
  const rel = relogio(new Date(2026, 11, 17, 10));
  assert.equal(rel.base, "2026-12-07"); // segunda-feira da semana anterior
  assert.equal(rel.hoje, "2026-12-17");
  assert.equal(rel.hora, 250);
  assert.equal(rel.horaDoDia("2026-12-18"), 264);
  assert.equal(rel.dataDaHora(270), "2026-12-18");
  assert.equal(quando(270, rel), "sexta, 18/12, 6h");
});

test("relógio: hora quebrada é arredondada para cima (às 11h20 o turno das 11h já começou)", () => {
  assert.equal(relogio(new Date(2026, 11, 17, 11, 20)).hora, 252);
  assert.equal(relogio(new Date(2026, 11, 17, 11, 0)).hora, 251);
});

test("relógio: no domingo e na segunda a base é a segunda da semana anterior", () => {
  assert.equal(relogio(new Date(2026, 11, 20, 17)).base, "2026-12-07");
  assert.equal(relogio(new Date(2026, 11, 21, 8)).base, "2026-12-14");
  assert.equal(relogio(new Date(2026, 11, 21, 8)).hora, 176); // segunda da semana seguinte, 8h
});

test("datas: virada de mês e de ano", () => {
  assert.equal(somarDias("2026-12-30", 3), "2027-01-02");
  assert.equal(diaMes("2027-01-02"), "02/01");
  const rel = relogio(new Date(2026, 11, 30, 9));
  assert.equal(erroNasDatas("2027-01-02", "2027-01-04", rel), null);
  assert.ok(erroNasDatas("2026-12-32", "2026-12-32", rel)); // não existe, mesmo entre as datas permitidas
});

test("período: hoje começa agora; outro dia começa às 0h", () => {
  const rel = relogio(new Date(2026, 11, 17, 10));
  assert.deepEqual(periodo("2026-12-17", "2026-12-17", rel), { inicio: 250, duracao: 14 });
  assert.deepEqual(periodo("2026-12-18", "2026-12-19", rel), { inicio: 264, duracao: 48 });
});
