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

// ---------- Histórico de paradas ----------
import { linhasDoHistorico, duracaoPorExtenso } from "../site/js/unidades.js";

test("duração por extenso", () => {
  assert.equal(duracaoPorExtenso(15), "15 h");
  assert.equal(duracaoPorExtenso(24), "1 dia");
  assert.equal(duracaoPorExtenso(51), "2 dias e 3 h");
  assert.equal(duracaoPorExtenso(72), "3 dias");
});

test("histórico: a interrupção informada de novo pela mesma clínica marca a anterior como substituída", () => {
  const relH = relogio(new Date(2026, 11, 20, 21));
  const cedro = { clinica: "cedro", nome: "Cedro", cidade: "São Vicente", duracao: 48, motivo: "agua", motivo_texto: null };
  const informadas = [
    { ...cedro, id: 2, de: "2026-12-21", ate: "2026-12-21", informada_em: 200 },
    { ...cedro, id: 1, de: "2026-12-21", ate: "2026-12-23", informada_em: 100 },
  ];
  const linhas = linhasDoHistorico({ planos: [], informadas }, rede.clinicas, relH);
  assert.deepEqual(linhas.map((l) => [l.periodo, l.situacao]), [["em 21/12", "Informada"], ["de 21/12 a 23/12", "Substituída"]]);
});

test("histórico: planos e paradas informadas juntos, do mais recente ao mais antigo", () => {
  const relH = relogio(new Date(2026, 11, 20, 21));
  const planos = [
    { id: 7, paradas: ["cedro"], de: "2026-12-21", ate: "2026-12-22", duracao: 48, motivo: "maquina", motivo_texto: null, afetados: 20, atrasados: 2, aprovado_em: 300 },
    { id: 5, paradas: ["ipe"], de: "2026-12-20", ate: "2026-12-22", duracao: 51, motivo: "outro", motivo_texto: "Reforma elétrica", afetados: 59, atrasados: 12, aprovado_em: 100 },
  ];
  const informadas = [{ clinica: "cedro", nome: "Cedro", cidade: "São Vicente", de: "2026-12-21", ate: "2026-12-22", duracao: 48, motivo: "maquina", motivo_texto: null, informada_em: 200 }];
  const linhas = linhasDoHistorico({ planos, informadas }, rede.clinicas, relH);
  assert.deepEqual(linhas.map((l) => [l.situacao, l.clinicas, l.quem]), [
    ["Em vigor", "São Vicente (Cedro)", "Coordenação (plano aprovado)"],
    ["Informada", "São Vicente (Cedro)", "Clínica Cedro (interrupção informada)"],
    ["Substituído", "Santos (Ipê)", "Coordenação (plano aprovado)"],
  ]);
  assert.deepEqual(linhas[2], {
    quando: 100, clinicas: "Santos (Ipê)", periodo: "de 20/12 a 22/12", duracao: "2 dias e 3 h",
    motivo: "Outro: Reforma elétrica", quem: "Coordenação (plano aprovado)", afetados: 59, atrasados: 12, situacao: "Substituído",
  });
  assert.equal(linhas[1].afetados, null);
});
