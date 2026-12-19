// Suposicoes da equipe, a validar com especialistas. Iguais as de python/regras.py.
export const REGRAS = {
  limiteHoras: 72, // exemplo, a validar com nefrologista
  limiteLongo: 96,
  atrasoFixo: 1000, // custo de mais uma pessoa atrasada
  atrasoPorHora: 40, // custo de cada hora de atraso
  vencidoPorHora: 100, // idem, para quem ja passou (ou quase) do limite
  vencidoMargem: 12, // horas que faltam para contar como "quase"
  intervaloMinimo: 24, // horas entre duas sessoes
  kmPerto: 25, // acima disso, so se evitar atraso
  pesoViagem: 3, // viagem longa pesa mais para prioridade e transporte
  kmMaximo: 80,
  minutosPorKm: 2.4, // linha reta x 1,4, a 35 km/h
  preparoMin: 30, // avisar o paciente
  preparoTransporteMin: 60, // avisar e conseguir o transporte
  chegarAntesMin: 30,
  pesoPrioridade: 200, // prioridade marcada pela equipe de saude
};
export const TURNOS = [6, 11, 16];
export const GRUPOS = [[0, 2, 4], [1, 3, 5]]; // seg/qua/sex e ter/qui/sab
