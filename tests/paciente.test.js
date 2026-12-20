// A página do paciente mostra o mesmo que a tela Pacientes da coordenação.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { calcular, detalhar, sessoes, vazio } from "../site/js/cenario.js";
import { relogio } from "../site/js/tempo.js";
import { montarSessao } from "../site/js/paciente.js";

const rede = JSON.parse(fs.readFileSync(new URL("../site/dados/rede.json", import.meta.url), "utf8"));
const REL = relogio(new Date(2026, 11, 17, 10)); // quinta, 10h

// O que api/sessao.php devolve para um paciente do plano.
function doServidor(r, p, base = REL.base) {
  const v = r.vagaPorId[r.plano[p.id]];
  const { id, grupo, turno, x, y, faltou, transporte } = p;
  const clinica = (cid) => { const c = r.porId[cid]; return { id: c.id, nome: c.nome, cidade: c.cidade, x: c.x, y: c.y }; };
  return {
    base, de: "2026-12-17", ate: "2026-12-19", inicio: r.inicio,
    paciente: { id, grupo, turno, x, y, faltou, transporte },
    origem: clinica(p.clinica), destino: v ? clinica(v.clinica) : null, hora: v ? v.hora : null,
  };
}

test("para cada paciente de Santos: mesma vaga, viagem, transporte e semana da tela Pacientes", () => {
  const r = calcular(rede, { ...vazio(REL), paradas: ["ipe"] }, REL);
  for (const p of r.afetados) {
    const d = detalhar(r, p);
    const s = montarSessao(doServidor(r, p), REL);
    assert.equal(s.v?.hora, d.v?.hora, p.id);
    assert.equal(s.viagem, Math.round(d.av.viagem), p.id);
    assert.equal(s.saida, d.saida, p.id);
    assert.deepEqual(s.semana, sessoes(r, p, d.v), p.id);
  }
});

test("paciente sem vaga: sem horário, sem viagem", () => {
  const r = calcular(rede, { ...vazio(REL), paradas: ["ipe"] }, REL);
  const p = r.afetados[0];
  const s = montarSessao({ ...doServidor(r, p), destino: null, hora: null }, REL);
  assert.equal(s.v, null);
  assert.equal(s.viagem, null);
  assert.equal(s.semana[1].estado, "semvaga");
});
