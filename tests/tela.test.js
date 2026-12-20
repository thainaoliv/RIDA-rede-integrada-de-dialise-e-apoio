import test from "node:test";
import assert from "node:assert/strict";
import { quando, dia, diaCurto, horaMinuto } from "../site/js/tela.js";

test("quando: horas viram dia da semana e hora", () => {
  assert.equal(quando(256), "quinta, 16h"); // exemplo da especificação
  assert.equal(quando(250), "quinta, 10h"); // "agora"
  assert.equal(quando(270), "sexta, 6h");
  assert.equal(quando(0), "segunda, 0h");
  assert.equal(quando(168 + 30), "terça, 6h"); // semana seguinte
});

test("dia e diaCurto", () => {
  assert.equal(dia(304), "sábado");
  assert.equal(diaCurto(304), "sáb");
});

test("horaMinuto: saída do transporte", () => {
  assert.equal(horaMinuto(256 * 60 - 48), "15h12");
  assert.equal(horaMinuto(270 * 60), "6h00");
});

test("diaEHora: hoje, amanhã ou o dia com a data", async () => {
  const { diaEHora, maiuscula } = await import("../site/js/tela.js");
  const { relogio } = await import("../site/js/tempo.js");
  const rel = relogio(new Date(2026, 11, 17, 10)); // quinta, 17/12, 10h
  assert.equal(diaEHora(256, rel), "hoje, às 16h");
  assert.equal(diaEHora(270, rel), "amanhã, às 6h");
  assert.equal(diaEHora(342, rel), "segunda, 21/12, às 6h");
  assert.equal(maiuscula(diaEHora(256, rel)), "Hoje, às 16h");
});
