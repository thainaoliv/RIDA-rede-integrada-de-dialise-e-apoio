import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { proximoDia, periodoDoAviso, sessoesNoAviso, partesDoTexto, cenarioDoAviso, momento } from "../site/js/avisos.js";
import { relogio } from "../site/js/tempo.js";

const REL = relogio(new Date(2026, 11, 17, 10)); // quinta, 10h: o "agora" da especificação
const ler = (arq) => JSON.parse(fs.readFileSync(new URL(arq, import.meta.url), "utf8"));
const rede = ler("../site/dados/rede.json");
const avisos = Object.fromEntries(ler("../site/dados/avisos.json").map((a) => [a.id, a]));
const gravadas = ler("../site/dados/leituras-gravadas.json").leituras;
// A leitura do gabarito, como se a IA tivesse acertado tudo.
const certa = (id) => ({ ...avisos[id].gabarito, trechos: [] });

test("o dia da semana do aviso é o próximo com esse nome, a contar de hoje", () => {
  assert.equal(proximoDia("quinta", "2026-12-17"), "2026-12-17");
  assert.equal(proximoDia("sexta", "2026-12-17"), "2026-12-18");
  assert.equal(proximoDia("quarta", "2026-12-17"), "2026-12-23");
  assert.equal(proximoDia("quinta", "2026-12-20"), "2026-12-24"); // de domingo
});

test("exemplo da especificação: falta de água em Santos, quinta 8h às 20h, afeta 22 sessões da Ipê", () => {
  const s = sessoesNoAviso(rede, certa("a01"), REL);
  assert.equal(s.total, 22);
  assert.deepEqual(s.clinicas.map((c) => c.id), ["ipe"]);
  // A das 6h começou antes de agora (10h) e já foi feita; entram as de 11h e 16h.
  assert.deepEqual(s.clinicas[0].horarios.map((h) => h.hora % 24), [11, 16]);
});

test("aviso sem previsão de fim conta até o fim do dia; sem risco não conta nada", () => {
  const p = periodoDoAviso(certa("a05"), REL);
  assert.equal(p.semFim, true);
  assert.equal(p.fim - p.inicio, 15); // das 9h até a meia-noite
  assert.equal(periodoDoAviso(certa("a06"), REL), null);
  assert.equal(sessoesNoAviso(rede, certa("a06"), REL).total, 0);
});

test("aviso que vira a noite: sexta 22h a sábado 6h não pega nenhuma sessão", () => {
  const p = periodoDoAviso(certa("a08"), REL);
  assert.deepEqual([p.de, p.ate], ["2026-12-18", "2026-12-19"]);
  assert.equal(sessoesNoAviso(rede, certa("a08"), REL).total, 0);
});

test("estrada entre duas cidades lista as clínicas das duas", () => {
  const s = sessoesNoAviso(rede, certa("a04"), REL);
  assert.deepEqual(s.clinicas.map((c) => c.cidade).sort(), ["Itanhaém", "Mongaguá"]);
});

test("13h30 aparece como 13h30", () => {
  assert.equal(momento(periodoDoAviso(certa("a12"), REL).inicio, REL), "sexta, 18/12, 13h30");
});

test("os trechos da IA ficam marcados no texto original, sem mudar o texto", () => {
  for (const [id, l] of Object.entries(gravadas)) {
    const partes = partesDoTexto(avisos[id].texto, l.trechos);
    assert.equal(partes.map((p) => p.texto).join(""), avisos[id].texto, id);
    assert.ok(partes.some((p) => p.marcado), id);
  }
  assert.deepEqual(partesDoTexto("abc abc", ["abc", "abc", ""]).map((p) => [p.texto, p.marcado]),
    [["abc", true], [" ", false], ["abc", true]]);
});

test("Preparar plano marca a clínica com as datas e o motivo do aviso", () => {
  const { cenario } = cenarioDoAviso(rede, certa("a01"), REL);
  assert.deepEqual(cenario.paradas, ["ipe"]);
  assert.deepEqual([cenario.de, cenario.ate, cenario.motivo], ["2026-12-17", "2026-12-17", "agua"]);
  assert.equal(cenarioDoAviso(rede, certa("a02"), REL).cenario.motivo, "chuva_estrada");
});

test("Preparar plano explica quando as datas ainda não cabem ou já passaram", () => {
  const domingo = relogio(new Date(2026, 11, 20, 10));
  assert.match(cenarioDoAviso(rede, certa("a01"), domingo).erro, /até 3 dias.*24\/12/);
  const quintaNoite = relogio(new Date(2026, 11, 17, 21));
  assert.match(cenarioDoAviso(rede, certa("a01"), quintaNoite).erro, /já passou/);
  assert.ok(cenarioDoAviso(rede, certa("a06"), REL).erro);
});
