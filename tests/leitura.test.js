// Confere a leitura de avisos pela IA (site/api/leitura.php) sem gastar a IA de verdade:
// um servidor falso, aqui mesmo, faz o papel do Gemini. Só roda onde há PHP instalado.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { execFile, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const temPhp = (() => {
  try { execFileSync("php", ["-r", "exit(function_exists('curl_init') ? 0 : 1);"], { stdio: "ignore" }); return true; } catch { return false; }
})();
const pular = { skip: !temPhp && "PHP com curl não instalado neste computador" };

const arquivo = (p) => fileURLToPath(new URL(p, import.meta.url));
const leituraPhp = arquivo("../site/api/leitura.php");
const pedido = JSON.parse(fs.readFileSync(arquivo("../site/dados/pedido-ia.json"), "utf8"));
const avisos = JSON.parse(fs.readFileSync(arquivo("../site/dados/avisos.json"), "utf8"));
const rede = JSON.parse(fs.readFileSync(arquivo("../site/dados/rede.json"), "utf8"));
const cidades = [...new Set(rede.clinicas.map((c) => c.cidade))].sort();
const a01 = avisos.find((a) => a.id === "a01");

const conferir = (leitura, texto = a01.texto) => JSON.parse(execFileSync("php", ["-r",
  `require $argv[1]; echo json_encode(conferirLeitura(json_decode($argv[2], true), $argv[3], json_decode($argv[4], true)), JSON_UNESCAPED_UNICODE);`,
  leituraPhp, JSON.stringify(leitura), texto, JSON.stringify(cidades)], { encoding: "utf8" }));

const certa = {
  risco: "agua", cidades: ["Santos"], inicio: { dia: "quinta", hora: 8 }, fim: { dia: "quinta", hora: 20 },
  trechos: ["manutenção na rede de água", "Gonzaga, em Santos"],
};

test("conferência aceita a leitura certa do a01", pular, () => {
  assert.deepEqual(conferir(certa), { leitura: certa });
});

test("conferência recusa risco, cidade, hora e trecho inventados", pular, () => {
  assert.match(conferir({ ...certa, risco: "incêndio" }).erro, /risco/);
  assert.match(conferir({ ...certa, cidades: ["Gonzaga"] }).erro, /cidade fora da rede/);
  assert.match(conferir({ ...certa, inicio: { dia: "quinta", hora: 25 } }).erro, /hora/);
  assert.match(conferir({ ...certa, fim: { dia: "quinta-feira", hora: 20 } }).erro, /dia da semana/);
  assert.match(conferir({ ...certa, trechos: ["falta de água o dia todo"] }).erro, /trecho/);
  assert.match(conferir({ ...certa, trechos: [] }).erro, /trechos/);
  assert.match(conferir({ ...certa, inicio: null }).erro, /início/);
  assert.match(conferir("não sei").erro, /objeto/);
});

test("conferência aceita fim nulo e limpa o aviso sem risco", pular, () => {
  assert.equal(conferir({ ...certa, fim: null }).leitura.fim, null);
  const a06 = avisos.find((a) => a.id === "a06");
  const r = conferir({ risco: "nenhum", cidades: ["Guarujá"], inicio: { dia: "sábado", hora: 0 }, fim: null, trechos: ["CANCELADO"] }, a06.texto);
  assert.deepEqual(r.leitura, { risco: "nenhum", cidades: [], inicio: null, fim: null, trechos: ["CANCELADO"] });
});

// Liga um Gemini falso que responde com `resposta` e guarda o pedido recebido.
async function comIaFalsa(status, resposta, fazer) {
  let recebido;
  const srv = http.createServer((req, res) => {
    let corpo = "";
    req.on("data", (c) => (corpo += c));
    req.on("end", () => {
      recebido = { url: req.url, chave: req.headers["x-goog-api-key"], corpo: JSON.parse(corpo) };
      res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(resposta));
    });
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  try {
    const endereco = `http://127.0.0.1:${srv.address().port}/v1beta/models/%s:generateContent`;
    const codigo = `require $argv[1]; echo json_encode(perguntarIa($argv[2], json_decode($argv[3], true),
      json_decode($argv[4], true), 'chave-de-teste-123456789012345', 'modelo-teste', 15, $argv[5]), JSON_UNESCAPED_UNICODE);`;
    const saida = await new Promise((ok, falha) => execFile("php", ["-r", codigo, leituraPhp, a01.texto,
      JSON.stringify(pedido), JSON.stringify(cidades), endereco], { encoding: "utf8" }, (e, out) => (e ? falha(e) : ok(out))));
    return fazer(JSON.parse(saida), recebido);
  } finally {
    srv.close();
  }
}

const respostaGemini = (leitura) => ({ candidates: [{ content: { parts: [{ text: "pensando", thought: true }, { text: JSON.stringify(leitura) }] } }] });

test("perguntarIa manda só o texto do aviso, com a chave no cabeçalho, e confere a resposta", pular, () =>
  comIaFalsa(200, respostaGemini(certa), (r, recebido) => {
    assert.deepEqual(r, { leitura: certa });
    assert.equal(recebido.url, "/v1beta/models/modelo-teste:generateContent");
    assert.equal(recebido.chave, "chave-de-teste-123456789012345");
    assert.deepEqual(recebido.corpo.contents, [{ role: "user", parts: [{ text: a01.texto }] }]);
    assert.equal(recebido.corpo.generationConfig.responseMimeType, "application/json");
    assert.deepEqual(recebido.corpo.generationConfig.responseJsonSchema, pedido.esquema);
    assert.match(recebido.corpo.systemInstruction.parts[0].text, /Santos, São Vicente/);
  }));

test("perguntarIa recusa a resposta inventada e explica os erros da IA sem mostrar a chave", pular, async () => {
  await comIaFalsa(200, respostaGemini({ ...certa, cidades: ["Lisboa"] }), (r) => assert.match(r.erro, /recusada na conferência: cidade fora da rede/));
  await comIaFalsa(400, { error: { message: "API key not valid. Please pass a valid API key." } }, (r) => assert.match(r.erro, /chave da IA foi recusada/));
  await comIaFalsa(429, { error: { message: "Quota exceeded" } }, (r) => assert.match(r.erro, /limite de uso/));
  await comIaFalsa(500, {}, (r) => {
    assert.equal(r.erro, "A IA respondeu com erro 500.");
    assert.doesNotMatch(JSON.stringify(r), /chave-de-teste/);
  });
});

test("gabarito dos avisos usa só cidades da rede e dias do esquema", () => {
  const dias = pedido.esquema.properties.inicio.anyOf[0].properties.dia.enum;
  for (const a of avisos) {
    assert.ok(pedido.esquema.properties.risco.enum.includes(a.gabarito.risco), a.id);
    for (const c of a.gabarito.cidades) assert.ok(cidades.includes(c), `${a.id}: ${c}`);
    for (const m of [a.gabarito.inicio, a.gabarito.fim]) if (m) assert.ok(dias.includes(m.dia), `${a.id}: ${m.dia}`);
  }
});
