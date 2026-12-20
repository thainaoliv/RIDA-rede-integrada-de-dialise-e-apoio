import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { resumo, diasDoGrupo } from "../site/js/unidades.js";
import { calcular, vazio } from "../site/js/cenario.js";
import { relogio } from "../site/js/tempo.js";

const REL = relogio(new Date(2026, 11, 17, 10)); // quinta, 10h: o "agora" da especificação

const rede = JSON.parse(fs.readFileSync(new URL("../site/dados/rede.json", import.meta.url), "utf8"));

test("cada paciente ocupa um lugar: pacientes + lugares livres = lugares da clínica", () => {
  for (const u of resumo(rede)) {
    assert.equal(u.pacientes.length + u.livres, u.lugares, u.c.id);
    assert.equal(u.lugares, u.c.maquinas * 6);
  }
});

test("as 9 clínicas somam todos os pacientes da rede", () => {
  const linhas = resumo(rede);
  assert.equal(linhas.length, 9);
  assert.equal(linhas.reduce((t, u) => t + u.pacientes.length, 0), rede.pacientes.length);
});

test("com Santos parada, a coluna situação mostra parada e quem recebe", () => {
  const cenario = { ...vazio(REL), paradas: ["ipe"] };
  const r = calcular(rede, cenario, REL);
  const linhas = resumo(rede, r, cenario.paradas);
  assert.ok(linhas.find((u) => u.c.id === "ipe").parada);
  assert.equal(linhas.reduce((t, u) => t + u.recebe, 0), 59 - r.medida.semVaga);
});

test("dias de cada grupo", () => {
  assert.equal(diasDoGrupo(0), "seg/qua/sex");
  assert.equal(diasDoGrupo(1), "ter/qui/sáb");
});
