"""Compara os quatro metodos em paradas sorteadas. Uso: python python/comparar.py"""
import json
from pathlib import Path

import numpy as np

from plano import medir, plano_fila, plano_grupo
from rede import criar_rede, montar_parada

RAIZ = Path(__file__).resolve().parent.parent
METODOS = ("perto", "primeira", "espera", "grupo")
MEDIDAS = ("afetados", "atrasados", "muito_atrasados", "prioridade_atrasada", "sem_vaga", "maior_espera", "km")
PARADAS, DURACAO = 1000, 72

if __name__ == "__main__":
    saida = {"paradas": PARADAS, "duracao_horas": DURACAO, "lotacoes": {}}
    for lotacao in (0.75, 0.85, 0.92):
        rng = np.random.default_rng(2026)
        linhas = {m: [] for m in METODOS}
        for _ in range(PARADAS):
            rede = criar_rede(rng, lotacao)
            c = rede["clinicas"]
            parou = c[rng.integers(len(c))]["id"]
            agora = 168 + 24 * int(rng.integers(6)) + 10
            p, v = montar_parada(rede, {parou}, agora, DURACAO)
            p = [p[i] for i in rng.permutation(len(p))]  # ordem de chegada ao acaso
            for m in METODOS:
                plano = plano_grupo(p, v, c, agora) if m == "grupo" else plano_fila(m, p, v, c, agora)
                r = medir(plano, p, v, c, agora)
                linhas[m].append([r[k] for k in MEDIDAS])
        bloco = {m: dict(zip(MEDIDAS, np.mean(linhas[m], axis=0).round(1).tolist())) for m in METODOS}
        a = {m: np.array(linhas[m])[:, 1] for m in METODOS}
        bloco["grupo_melhor_ou_igual"] = {m: round(float((a["grupo"] <= a[m]).mean()), 3) for m in METODOS[:3]}
        saida["lotacoes"][str(round(lotacao * 100))] = bloco
        print(f"{lotacao:.0%}", {m: bloco[m]["atrasados"] for m in METODOS}, "de", bloco["grupo"]["afetados"])
    (RAIZ / "site/dados/resultados.json").write_text(json.dumps(saida, indent=1), encoding="utf-8")
