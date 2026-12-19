"""Gera os dados ficticios do site e do banco. Uso: python python/gerar.py"""
import json
from pathlib import Path

import numpy as np

from plano import medir, plano_fila, plano_grupo
from rede import criar_rede, montar_parada

RAIZ = Path(__file__).resolve().parent.parent
SEMENTE = 48  # mesmo numero, mesmos dados


def sql(valor):
    if isinstance(valor, bool):
        return str(int(valor))
    return str(valor) if isinstance(valor, (int, float)) else "'" + str(valor).replace("'", "''") + "'"


def inserir(tabela, campos, linhas):
    valores = ",\n".join("(" + ", ".join(sql(x) for x in linha) + ")" for linha in linhas)
    return f"INSERT INTO {tabela} ({', '.join(campos)}) VALUES\n{valores};\n"


def conferencia():
    """Casos resolvidos em Python, usados para testar o JavaScript."""
    casos = []
    for s in range(12):
        rng = np.random.default_rng(s)
        rede = criar_rede(rng, [0.75, 0.85, 0.95][s % 3])
        paradas = ["ipe"] if s % 4 else ["ipe", "cedro"]
        agora, duracao = 168 + 24 * (s % 6) + 10, [14, 72][s % 2]
        p, v = montar_parada(rede, set(paradas), agora, duracao)
        c = rede["clinicas"]
        casos.append({
            "rede": rede, "paradas": paradas, "agora": agora, "duracao": duracao,
            "afetados": len(p), "vagas": len(v),
            "custo": {m: medir(plano_grupo(p, v, c, agora, m), p, v, c, agora, m)["custo"]
                      for m in ("protege", "menos_atrasos")},
            "atrasados": {m: medir(plano_fila(m, p, v, c, agora), p, v, c, agora)["atrasados"]
                          for m in ("perto", "primeira", "espera")},
        })
    return casos


if __name__ == "__main__":
    rede = criar_rede(np.random.default_rng(SEMENTE), 0.85)
    (RAIZ / "site/dados/rede.json").write_text(json.dumps(rede, ensure_ascii=False), encoding="utf-8")
    (RAIZ / "tests/casos-python.json").write_text(json.dumps(conferencia(), ensure_ascii=False), encoding="utf-8")
    cp = ["id", "clinica", "grupo", "turno", "x", "y", "faltou", "prioridade", "transporte"]
    cc = ["id", "nome", "cidade", "x", "y", "maquinas"]
    texto = "-- Dados ficticios gerados por python/gerar.py. Nao edite a mao.\nSET NAMES utf8mb4;\n"
    texto += inserir("clinicas", cc, [[c[k] for k in cc] for c in rede["clinicas"]])
    texto += inserir("pacientes", cp, [[p[k] for k in cp] for p in rede["pacientes"]])
    texto += inserir("livres", ["clinica", "grupo", "turno", "quantidade"],
                     [[c, g, t, q] for c, gs in rede["livres"].items() for g, ts in enumerate(gs) for t, q in enumerate(ts)])
    (RAIZ / "banco/2-dados.sql").write_text(texto, encoding="utf-8")
    print(len(rede["pacientes"]), "pacientes ficticios gerados")
