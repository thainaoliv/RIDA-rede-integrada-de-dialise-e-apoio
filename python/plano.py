"""Os quatro jeitos de distribuir pacientes em vagas, medidos da mesma forma."""
import math

import numpy as np
from scipy.optimize import linear_sum_assignment

from regras import PROIBIDO, REGRAS, SEM_VAGA


def avaliar(p, v, c, agora):
    """Distancia, viagem, espera e se esta vaga serve para este paciente."""
    km = math.hypot(p["x"] - c["x"], p["y"] - c["y"])
    viagem = km * REGRAS["minutos_por_km"]
    preparo = REGRAS["preparo_transporte_min" if p.get("transporte") else "preparo_min"]
    espera = v["hora"] - p["ultima"]
    serve = (
        km <= REGRAS["km_maximo"]
        and espera >= REGRAS["intervalo_minimo"]
        and v["hora"] * 60 >= agora * 60 + preparo + viagem + REGRAS["chegar_antes_min"]
        and v["hora"] % 24 >= p.get("depois_das", 0)
    )
    return km, viagem, espera, serve


def custo(p, km, espera, serve, modo="protege"):
    """Quanto menor, melhor. Atraso pesa mais que distancia longa, que pesa mais que km.

    protege: quem ja passou do limite vai primeiro. menos_atrasos: menos gente acima do limite.
    """
    if not serve:
        return PROIBIDO
    excesso = max(0, espera - REGRAS["limite_horas"])
    if modo == "protege" and p.get("vencido"):
        atraso = REGRAS["vencido_por_hora"] * excesso
    else:
        atraso = REGRAS["atraso_fixo"] + REGRAS["atraso_por_hora"] * excesso if excesso else 0
    peso = REGRAS["peso_prioridade"] if p.get("prioridade") else 1
    viagem = (100 if km > REGRAS["km_perto"] else 0) + 0.05 * km
    return peso * atraso + viagem * (REGRAS["peso_viagem"] if p.get("prioridade") or p.get("transporte") else 1)


def plano_grupo(pacientes, vagas, clinicas, agora, modo="protege"):
    if not pacientes:
        return {}
    c = {x["id"]: x for x in clinicas}
    n = len(pacientes)
    m = np.zeros((n, len(vagas) + n))
    for i, p in enumerate(pacientes):
        peso = REGRAS["peso_prioridade"] if p.get("prioridade") else 1
        m[i, len(vagas):] = SEM_VAGA * peso
        for j, v in enumerate(vagas):
            km, _, espera, serve = avaliar(p, v, c[v["clinica"]], agora)
            m[i, j] = custo(p, km, espera, serve, modo)
    linhas, colunas = linear_sum_assignment(m)
    return {pacientes[i]["id"]: vagas[j]["id"] if j < len(vagas) else None for i, j in zip(linhas, colunas)}


def plano_fila(metodo, pacientes, vagas, clinicas, agora):
    """perto: clinica mais perto com vaga. primeira: vaga mais cedo. espera: quem espera ha mais tempo."""
    c = {x["id"]: x for x in clinicas}
    fila = sorted(pacientes, key=lambda p: p["ultima"]) if metodo == "espera" else pacientes
    usadas, plano = set(), {}
    for p in fila:
        opcoes = []
        for v in vagas:
            if v["id"] in usadas:
                continue
            km, _, espera, serve = avaliar(p, v, c[v["clinica"]], agora)
            if serve:
                opcoes.append(((km, espera) if metodo == "perto" else (espera, km), v["id"]))
        plano[p["id"]] = min(opcoes)[1] if opcoes else None
        usadas.add(plano[p["id"]])
    return plano


def medir(plano, pacientes, vagas, clinicas, agora, modo="protege"):
    c = {x["id"]: x for x in clinicas}
    v_id = {v["id"]: v for v in vagas}
    r = dict(afetados=len(pacientes), atrasados=0, muito_atrasados=0, prioridade_atrasada=0, sem_vaga=0, km=0.0, custo=0.0, maior_espera=0)
    for p in pacientes:
        v = v_id.get(plano[p["id"]])
        if v is None:
            atrasado = muito = True
            r["sem_vaga"] += 1
            r["custo"] += SEM_VAGA * (REGRAS["peso_prioridade"] if p.get("prioridade") else 1)
        else:
            km, _, espera, serve = avaliar(p, v, c[v["clinica"]], agora)
            assert serve, (p["id"], v["id"])
            atrasado, muito = espera > REGRAS["limite_horas"], espera > REGRAS["limite_longo"]
            r["km"] += km
            r["maior_espera"] = max(r["maior_espera"], espera)
            r["custo"] += custo(p, km, espera, serve, modo)
        r["atrasados"] += atrasado
        r["muito_atrasados"] += muito
        r["prioridade_atrasada"] += atrasado and bool(p.get("prioridade"))
    return r
