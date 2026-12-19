"""Cria a rede ficticia da Baixada Santista. Cidades reais, clinicas e pacientes inventados."""
import numpy as np

from regras import REGRAS

TURNOS = (6, 11, 16)
GRUPOS = ((0, 2, 4), (1, 3, 5))  # seg/qua/sex e ter/qui/sab

# x e y em km a partir do centro de Santos (posicao aproximada da cidade)
CLINICAS = [
    ("ipe", "Ipê", "Santos", 0.0, 0.0, 12),
    ("cedro", "Cedro", "São Vicente", -6.3, -0.3, 12),
    ("aroeira", "Aroeira", "Praia Grande", -8.3, -5.4, 10),
    ("pitanga", "Pitanga", "Cubatão", -9.7, 7.2, 8),
    ("manaca", "Manacá", "Guarujá", 7.5, -3.7, 10),
    ("embauba", "Embaúba", "Bertioga", 19.4, 11.7, 6),
    ("caju", "Caju", "Mongaguá", -29.6, -14.7, 6),
    ("angico", "Angico", "Itanhaém", -46.7, -24.7, 8),
    ("jatoba", "Jatobá", "Peruíbe", -67.8, -39.8, 6),
]


def clinicas():
    campos = ("id", "nome", "cidade", "x", "y", "maquinas")
    return [dict(zip(campos, c)) for c in CLINICAS]


def criar_rede(rng, lotacao=0.85):
    """Devolve clinicas, pacientes e vagas livres por grupo e turno."""
    lista = clinicas()
    pacientes, livres = [], {}
    for c in lista:
        livres[c["id"]] = []
        for g in range(2):
            linha = []
            for t in range(3):
                taxa = np.clip(rng.normal(lotacao, 0.05), 0, 1)
                ocupadas = int(rng.binomial(c["maquinas"], taxa))
                linha.append(c["maquinas"] - ocupadas)
                for _ in range(ocupadas):
                    pacientes.append({
                        "clinica": c["id"], "grupo": g, "turno": t,
                        "x": round(c["x"] + rng.normal(0, 3), 1),
                        "y": round(c["y"] + rng.normal(0, 3), 1),
                        "faltou": bool(rng.random() < 0.08),
                        "prioridade": bool(rng.random() < 0.10),
                        "transporte": bool(rng.random() < 0.25),
                    })
            livres[c["id"]].append(linha)
    ordem = rng.permutation(len(pacientes))
    for n, i in enumerate(ordem, 1):
        pacientes[i]["id"] = f"{n:03d}"
    pacientes.sort(key=lambda p: p["id"])
    return {"clinicas": lista, "pacientes": pacientes, "livres": livres}


def montar_parada(rede, paradas, agora, duracao):
    """Quem perde a proxima sessao e quais vagas existem nos 7 dias seguintes.

    Horas contadas a partir da segunda-feira, 0h, da semana anterior.
    """
    afetados = []
    for p in rede["pacientes"]:
        if p["clinica"] not in paradas:
            continue
        agenda = [s * 168 + d * 24 + TURNOS[p["turno"]] for s in range(4) for d in GRUPOS[p["grupo"]]]
        antes = [h for h in agenda if h < agora]
        proxima = next(h for h in agenda if h >= agora)
        if proxima < agora + duracao:
            ultima = antes[-2] if p["faltou"] else antes[-1]
            vencido = agora + REGRAS["vencido_margem"] - ultima > REGRAS["limite_horas"]
            afetados.append({**p, "ultima": ultima, "perdida": proxima, "vencido": vencido})
    vagas = []
    for c in rede["clinicas"]:
        if c["id"] in paradas:
            continue
        for dia in range(agora // 24, agora // 24 + 8):
            if dia % 7 == 6:  # domingo fechado
                continue
            g = 0 if dia % 7 in GRUPOS[0] else 1
            for t, h in enumerate(TURNOS):
                hora = dia * 24 + h
                if agora < hora <= agora + 168:
                    for n in range(rede["livres"][c["id"]][g][t]):
                        vagas.append({"id": f'{c["id"]}-{hora}-{n}', "clinica": c["id"], "hora": hora})
    return afetados, vagas
