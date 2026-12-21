// Chatbot do paciente: respostas com os dados da sessão e fonte só onde foi conferida.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { calcular, detalhar, vazio } from "../site/js/cenario.js";
import { relogio } from "../site/js/tempo.js";
import { montarSessao } from "../site/js/paciente.js";
import { PERGUNTAS, FONTES, responder } from "../site/js/conversa.js";

const rede = JSON.parse(fs.readFileSync(new URL("../site/dados/rede.json", import.meta.url), "utf8"));
const REL = relogio(new Date(2026, 11, 17, 10)); // quinta, 17/12, 10h
const r = calcular(rede, { ...vazio(REL), paradas: ["ipe"] }, REL); // Santos, de 17/12 a 19/12

// O que api/sessao.php devolve para o paciente p.
function doServidor(p, mais = {}) {
  const v = r.vagaPorId[r.plano[p.id]];
  const clinica = (id) => { const c = r.porId[id]; return { id: c.id, nome: c.nome, cidade: c.cidade, x: c.x, y: c.y }; };
  const { id, grupo, turno, x, y, faltou, transporte } = p;
  return {
    base: REL.base, de: "2026-12-17", ate: "2026-12-19", inicio: r.inicio, motivo: "agua", motivo_texto: null,
    paciente: { id, grupo, turno, x, y, faltou, transporte },
    origem: clinica(p.clinica), destino: v ? clinica(v.clinica) : null, hora: v ? v.hora : null, ...mais,
  };
}
const pergunta = (id, p, mais) => { const d = doServidor(p, mais); return responder(id, montarSessao(d, REL), d, REL); };
const comVaga = r.afetados.filter((p) => r.plano[p.id]);
const comTransporte = comVaga.find((p) => p.transporte);
const semTransporte = comVaga.find((p) => !p.transporte);

test("são 7 perguntas", () => {
  assert.equal(PERGUNTAS.length, 7);
});

test("onde: a clínica e a cidade da vaga do paciente", () => {
  const p = comVaga[0], c = r.porId[r.vagaPorId[r.plano[p.id]].clinica];
  const { texto } = pergunta("onde", p);
  assert.match(texto, new RegExp(`clínica ${c.nome}, em ${c.cidade}`));
  assert.match(texto, new RegExp(`${Math.round(detalhar(r, p).av.viagem)} minutos`));
});

test("chegar: 30 minutos antes da sessão", () => {
  const p = comVaga.find((x) => r.vagaPorId[r.plano[x.id]].hora % 24 === 16);
  assert.match(pergunta("chegar", p).texto, /Chegue até as 15h30, 30 minutos antes/);
});

test("transporte: com transporte mostra a saída; sem transporte oferece pedir", () => {
  const com = pergunta("transporte", comTransporte);
  assert.match(com.texto, /sai da sua casa às \d+h\d\d/);
  assert.equal(com.acao, undefined);
  const sem = pergunta("transporte", semTransporte);
  assert.match(sem.texto, /não há transporte combinado/);
  assert.equal(sem.acao, "transporte");
});

test("por que mudou: a clínica parada, as datas e o motivo (também o texto do Outro)", () => {
  const p = comVaga[0];
  assert.match(pergunta("porque", p).texto, /A clínica Ipê, em Santos, tem interrupção de 17\/12 a 19\/12\. Motivo: falta de água\./);
  assert.match(pergunta("porque", p, { motivo: "outro", motivo_texto: "Reforma do telhado" }).texto, /Motivo: reforma do telhado\./);
});

test("quando volto: primeira sessão na clínica dele depois do fim da parada", () => {
  for (const p of comVaga.slice(0, 10)) {
    const { texto } = pergunta("volta", p);
    assert.match(texto, /na clínica Ipê está marcada para/);
    assert.doesNotMatch(texto, /hoje|amanhã|sábado, 19\/12/); // a parada vai até sábado, 19/12
  }
});

test("o que levar: sem fonte oficial, manda confirmar com a equipe", () => {
  const r = pergunta("levar", comVaga[0]);
  assert.equal(r.fonte, undefined);
  assert.match(r.texto, /Confirme com a equipe/);
  assert.equal(r.acao, "equipe");
});

test("e se eu não puder ir: cita a fonte oficial e oferece falar com a equipe", () => {
  const r = pergunta("faltar", comVaga[0]);
  assert.equal(r.fonte, FONTES.hemodialise);
  assert.match(r.fonte.url, /^https:\/\/bvsms\.saude\.gov\.br\//);
  assert.equal(r.acao, "equipe");
});

test("paciente sem vaga: onde e horário dizem que a equipe vai entrar em contato", () => {
  const p = comVaga[0];
  for (const id of ["onde", "chegar"]) {
    const r = pergunta(id, p, { destino: null, hora: null });
    assert.match(r.texto, /sem vaga/);
    assert.equal(r.acao, "equipe");
  }
});
