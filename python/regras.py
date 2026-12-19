"""Regras do plano. Os valores sao suposicoes da equipe, a validar com especialistas."""

REGRAS = {
    "limite_horas": 72,            # exemplo, a validar com nefrologista
    "limite_longo": 96,
    "atraso_fixo": 1000,           # custo de mais uma pessoa atrasada
    "atraso_por_hora": 40,         # custo de cada hora de atraso
    "vencido_por_hora": 100,       # idem, para quem ja passou (ou quase) do limite
    "vencido_margem": 12,          # horas que faltam para contar como "quase"
    "intervalo_minimo": 24,        # horas entre duas sessoes
    "km_perto": 25,                # acima disso, so se evitar atraso
    "peso_viagem": 3,              # viagem longa pesa mais para prioridade e transporte
    "km_maximo": 80,
    "minutos_por_km": 2.4,         # linha reta x 1,4, a 35 km/h
    "preparo_min": 30,             # avisar o paciente
    "preparo_transporte_min": 60,  # avisar e conseguir o transporte
    "chegar_antes_min": 30,
    "peso_prioridade": 200,        # prioridade marcada pela equipe de saude
}
SEM_VAGA = 1e9
PROIBIDO = 1e15
