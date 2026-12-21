// Minha unidade: a frase do topo e quando o "Não veio" aparece.
import test from "node:test";
import assert from "node:assert/strict";
import { situacao, jaPassou } from "../site/js/unidade.js";
import { relogio } from "../site/js/tempo.js";

const REL = relogio(new Date(2026, 11, 17, 10)); // quinta, 17/12, 10h (hora 250)
const cedro = { id: "cedro", nome: "Cedro", cidade: "São Vicente", maquinas: 12 };
const base = { clinica: cedro, parada: null, paradas_informadas: [] };

test("sem parada: funcionando", () => {
  assert.deepEqual(situacao(base, REL), { parada: false, texto: "São Vicente, 12 máquinas. Funcionando." });
});

test("parada no plano aprovado: datas e motivo", () => {
  const d = { ...base, parada: { de: "2026-12-17", ate: "2026-12-19", motivo: "outro", motivo_texto: "Reforma elétrica" } };
  assert.deepEqual(situacao(d, REL), { parada: true, texto: "São Vicente, 12 máquinas. Interrupção de 17/12 a 19/12 no plano aprovado. Motivo: reforma elétrica." });
});

test("parada informada só conta enquanto não acabou", () => {
  const informada = { de: "2026-12-18", ate: "2026-12-18", motivo: "agua", motivo_texto: null, informada_em: 0 };
  assert.match(situacao({ ...base, paradas_informadas: [informada] }, REL).texto, /Interrupção informada à coordenação, em 18\/12\./);
  const acabou = { ...informada, de: "2026-12-15", ate: "2026-12-16" };
  assert.equal(situacao({ ...base, paradas_informadas: [acabou] }, REL).parada, false);
});

test("plano aprovado e depois a clínica corrige: mostra só a interrupção atual, com o motivo novo", () => {
  const parada = { de: "2026-12-17", ate: "2026-12-19", motivo: "maquina", motivo_texto: null };
  const soHoje = { de: "2026-12-17", ate: "2026-12-17", motivo: "agua", motivo_texto: null, informada_em: 200 };
  const d = { ...base, parada, plano: { aprovado_em: 100, chegadas: [] }, paradas_informadas: [soHoje] };
  assert.equal(situacao(d, REL).texto, "São Vicente, 12 máquinas. Interrupção hoje. Motivo: falta de água."
    + " Mudança informada à coordenação, que ainda vai aprovar o plano novo.");
  const antes = { ...soHoje, informada_em: 50 };
  assert.doesNotMatch(situacao({ ...d, paradas_informadas: [antes] }, REL).texto, /Mudança/);
});

test("informada de novo: vale a mais recente (a primeira da lista), mesmo que a antiga fosse mais longa", () => {
  const antiga = { de: "2026-12-17", ate: "2026-12-19", motivo: "agua", motivo_texto: null, informada_em: 0 };
  const soHoje = { ...antiga, ate: "2026-12-17", informada_em: 1 };
  assert.match(situacao({ ...base, paradas_informadas: [soHoje, antiga] }, REL).texto, /Interrupção informada à coordenação, hoje\./);
  // A mais recente já acabou: a antiga, substituída, não volta a valer.
  const ontem = { ...antiga, de: "2026-12-16", ate: "2026-12-16", informada_em: 2 };
  assert.equal(situacao({ ...base, paradas_informadas: [ontem, antiga] }, REL).parada, false);
});

test("\"Não veio\" só depois do horário da sessão", () => {
  assert.equal(jaPassou({ hora: 250 }, REL), true);
  assert.equal(jaPassou({ hora: 251 }, REL), false);
});

import { erroNasVagas } from "../site/js/unidade.js";

// Cedro com o plano de Santos: seg/qua/sex às 6h tem 1 lugar livre, já reservado para o paciente 099.
const vagas = {
  maximo: [[1, 2, 3], [1, 0, 1]],
  minimo: [[1, 0, 0], [0, 0, 0]],
  pacientes: [[11, 10, 9], [11, 12, 11]],
  reservas: [[[{ paciente: "099", hora: 342 }], [], []], [[], [], []]],
};
const dia = () => "segunda, 21/12";

test("vagas: tudo dentro do limite não tem erro", () => {
  assert.equal(erroNasVagas([[1, 0, 3], [0, 0, 1]], vagas, dia), null);
});

test("vagas: menos que a parada reservou explica quem está reservado", () => {
  assert.deepEqual(erroNasVagas([[0, 2, 3], [1, 0, 1]], vagas, dia), {
    g: 0, t: 0,
    texto: "Seg, qua e sex às 6h: a interrupção já reservou 1 lugar (segunda, 21/12: paciente 099). Para oferecer menos de 1, peça a troca à coordenação.",
  });
});

test("vagas: acima do máximo e número inválido", () => {
  assert.match(erroNasVagas([[1, 2, 3], [1, 1, 1]], vagas, dia).texto, /Ter, qui e sáb às 11h: o máximo é 0\. As outras 12 máquinas/);
  assert.match(erroNasVagas([[1, 2, 3], [NaN, 0, 1]], vagas, dia).texto, /escreva um número inteiro/);
  assert.match(erroNasVagas([[1, 2, 3], [-1, 0, 1]], vagas, dia).texto, /escreva um número inteiro/);
});

import { reservasPorDia } from "../site/js/unidade.js";

test("reservas agrupadas por dia: o mínimo é por dia, não a soma", () => {
  const nome = (h) => ({ 342: "segunda, 21/12", 390: "quarta, 23/12" })[h];
  const reservas = [{ paciente: "169", hora: 390 }, { paciente: "099", hora: 342 }, { paciente: "170", hora: 390 }];
  assert.deepEqual(reservasPorDia(reservas, nome), ["segunda, 21/12: paciente 099", "quarta, 23/12: pacientes 169 e 170"]);
  const vagas2 = { ...vagas, minimo: [[2, 0, 0], [0, 0, 0]], maximo: [[3, 2, 3], [1, 0, 1]], reservas: [[reservas, [], []], [[], [], []]] };
  assert.equal(erroNasVagas([[1, 0, 0], [0, 0, 0]], vagas2, nome).texto,
    "Seg, qua e sex às 6h: a interrupção já reservou 2 lugares por dia (segunda, 21/12: paciente 099; quarta, 23/12: pacientes 169 e 170). Para oferecer menos de 2, peça a troca à coordenação.");
});
