// Confere se a cópia em PHP de montarParada (site/api/dados.php) dá o mesmo resultado
// que a do JavaScript. Só roda onde há PHP instalado (no GitHub, sim; no computador, pode não ter).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { montarParada } from "../site/js/calculo.js";

const temPhp = (() => {
  try { execFileSync("php", ["-v"], { stdio: "ignore" }); return true; } catch { return false; }
})();

const arquivoRede = fileURLToPath(new URL("../site/dados/rede.json", import.meta.url));
const arquivoDados = fileURLToPath(new URL("../site/api/dados.php", import.meta.url));
const rede = JSON.parse(fs.readFileSync(arquivoRede, "utf8"));

function noPhp(paradas, duracao) {
  const codigo = `require $argv[1]; $rede = json_decode(file_get_contents($argv[2]), true);
    echo json_encode(montarParada($rede, json_decode($argv[3], true), 250, (int) $argv[4]));`;
  return JSON.parse(execFileSync("php", ["-r", codigo, arquivoDados, arquivoRede, JSON.stringify(paradas), String(duracao)], { encoding: "utf8" }));
}

function noJs(paradas, duracao) {
  const { afetados, vagas } = montarParada(rede, paradas, 250, duracao);
  const contagem = {};
  for (const v of vagas) contagem[`${v.clinica}-${v.hora}`] = (contagem[`${v.clinica}-${v.hora}`] ?? 0) + 1;
  return { afetados: afetados.map((p) => p.id), vagas: contagem };
}

for (const [paradas, duracao] of [[["ipe"], 72], [["ipe", "pitanga"], 72], [["cedro"], 14], [["jatoba", "caju"], 72]]) {
  test(`PHP e JavaScript montam a mesma parada: ${paradas.join(" e ")}, ${duracao} h`, { skip: !temPhp && "PHP não instalado neste computador" }, () => {
    assert.deepEqual(noPhp(paradas, duracao), noJs(paradas, duracao));
  });
}
