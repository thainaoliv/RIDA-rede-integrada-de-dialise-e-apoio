// Relógio do sistema: liga o calendário de verdade às horas do calculo.js.
// O calculo.js conta horas a partir da segunda-feira, 0h, da semana anterior (a "base").
// Datas como no campo de data do navegador: "2026-12-21". O mesmo está em site/api/dados.php.

export const DIAS_ATE_INICIO = 3; // a parada pode começar de hoje até daqui a 3 dias
export const DIAS_DE_PARADA = 3;  // e durar no máximo 3 dias

const HORA = 3600000; // em milissegundos

// Date → "2026-12-21" (data local, sem fuso)
export const textoData = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// "2026-12-21" → Date à meia-noite local
export function lerData(texto) {
  const [a, m, d] = texto.split("-").map(Number);
  return new Date(a, m - 1, d);
}

// "2026-12-21" mais 2 dias → "2026-12-23"
export function somarDias(texto, dias) {
  const d = lerData(texto);
  d.setDate(d.getDate() + dias);
  return textoData(d);
}

// "2026-12-21" → "21/12"
export const diaMes = (texto) => `${texto.slice(8, 10)}/${texto.slice(5, 7)}`;

// O relógio de agora (ou de outro momento, para os testes).
// hora: horas desde a base, arredondada para cima (às 11h20 o turno das 11h já começou).
export function relogio(agora = new Date()) {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const base = new Date(hoje);
  base.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7) - 7); // getDay: domingo = 0
  return {
    base: textoData(base),
    hoje: textoData(hoje),
    hora: Math.ceil((agora - base) / HORA),
    // "2026-12-21" → horas da base até a meia-noite desse dia
    horaDoDia: (texto) => Math.round((lerData(texto) - base) / HORA),
    // horas → "2026-12-21"
    dataDaHora: (hora) => somarDias(textoData(base), Math.floor(hora / 24)),
  };
}

// Confere as datas da parada. Devolve o motivo do erro, ou null se estiver tudo certo.
export function erroNasDatas(de, ate, rel) {
  const data = /^\d{4}-\d{2}-\d{2}$/;
  const valida = (t) => typeof t === "string" && data.test(t) && textoData(lerData(t)) === t; // recusa 31/02
  if (!valida(de) || !valida(ate)) return "Escolha as datas da interrupção.";
  if (de < rel.hoje) return "A interrupção não pode começar antes de hoje.";
  if (de > somarDias(rel.hoje, DIAS_ATE_INICIO)) return `A interrupção precisa começar em até ${DIAS_ATE_INICIO} dias.`;
  if (ate < de) return "A data final vem antes da data de início.";
  if (ate > somarDias(de, DIAS_DE_PARADA - 1)) return `A interrupção pode durar no máximo ${DIAS_DE_PARADA} dias.`;
  return null;
}

// O período da parada em horas do cálculo: começa agora (se for hoje) ou às 0h do dia escolhido,
// e vai até a meia-noite do último dia. inicioFixo: a hora em que o plano foi aprovado.
export function periodo(de, ate, rel, inicioFixo) {
  const inicio = inicioFixo ?? (de === rel.hoje ? rel.hora : rel.horaDoDia(de));
  return { inicio, duracao: rel.horaDoDia(ate) + 24 - inicio };
}
