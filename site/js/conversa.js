// Chatbot da página do paciente (ESPECIFICACAO 4.6). Perguntas prontas, sem texto livre e sem IA.
// As respostas usam os dados da sessão do paciente. Orientação de saúde só com fonte oficial
// conferida; sem fonte, a resposta manda confirmar com a equipe da clínica.
import { GRUPOS, TURNOS, REGRAS } from "./regras.js";
import { MOTIVOS, quandoPara } from "./cenario.js";
import { diaEHora, horaMinuto } from "./tela.js";

export const PERGUNTAS = [
  { id: "onde", texto: "Onde vai ser a minha sessão?" },
  { id: "chegar", texto: "Que horas preciso chegar?" },
  { id: "transporte", texto: "Preciso de transporte. Como peço?" },
  { id: "porque", texto: "Por que a minha sessão mudou?" },
  { id: "volta", texto: "Quando volto para a minha clínica?" },
  { id: "levar", texto: "O que preciso levar?" },
  { id: "faltar", texto: "E se eu não puder ir?" },
];

// Motivos do "Falar com a equipe". Iguais aos de api/pedidos.php.
export const MOTIVOS_PEDIDO = {
  transporte: "Transporte",
  horario: "Horário",
  distancia: "Distância",
  outro: "Outro motivo",
};

// Fontes oficiais, abertas e conferidas em 20/12/2026. Só cite o que está escrito nelas.
export const FONTES = {
  hemodialise: {
    nome: "Ministério da Saúde: Hemodiálise",
    url: "https://bvsms.saude.gov.br/hemodialise/",
  },
};

// Responde uma pergunta. s: montarSessao(); d: a resposta de api/sessao.php.
// Devolve { texto, fonte?, acao? }. acao: "transporte" (pedir transporte) ou "equipe" (falar com a equipe).
export function responder(id, s, d, rel) {
  const onde = s.v && `clínica ${d.destino.nome}, em ${d.destino.cidade}`;
  const semVaga = "Você ainda está sem vaga. A equipe da clínica vai entrar em contato para remarcar.";

  switch (id) {
    case "onde":
      if (!s.v) return { texto: semVaga, acao: "equipe" };
      return { texto: `Na ${onde}, ${diaEHora(s.v.hora, rel)}. A viagem da sua casa até lá leva cerca de ${s.viagem} minutos.` };

    case "chegar": {
      if (!s.v) return { texto: semVaga, acao: "equipe" };
      const chegada = s.v.hora * 60 - REGRAS.chegarAntesMin;
      return { texto: `Sua sessão é ${diaEHora(s.v.hora, rel)}. Chegue até as ${horaMinuto(chegada)}, ${REGRAS.chegarAntesMin} minutos antes.` };
    }

    case "transporte":
      if (s.saida !== null) {
        return { texto: `Seu transporte já está combinado: ele sai da sua casa às ${horaMinuto(s.saida)}. Esteja pronto nesse horário.` };
      }
      if (!s.v) {
        return { texto: "Você ainda está sem vaga. Se vai precisar de transporte, toque em Pedir transporte e a equipe combina junto com a vaga.", acao: "transporte" };
      }
      return { texto: "No seu plano não há transporte combinado. Se você precisa, toque em Pedir transporte e a equipe vai organizar a sua ida.", acao: "transporte" };

    case "porque": {
      const motivo = d.motivo === "outro" ? d.motivo_texto : MOTIVOS[d.motivo];
      const quando = quandoPara(d, rel);
      return {
        texto: `A clínica ${d.origem.nome}, em ${d.origem.cidade}, tem interrupção${quando ? ` ${quando}` : ""}` +
          `${motivo ? `. Motivo: ${motivo.charAt(0).toLowerCase()}${motivo.slice(1)}` : ""}. ` +
          "Por isso a sua sessão foi marcada em outra clínica.",
      };
    }

    case "volta": {
      if (s.fim === null) return { texto: "Confirme com a equipe da sua clínica quando as sessões voltam ao normal.", acao: "equipe" };
      // Primeira sessão marcada na clínica dele depois do fim da parada (e depois da vaga nova).
      const agenda = [0, 1, 2, 3].flatMap((sem) => GRUPOS[s.p.grupo].map((dia) => sem * 168 + dia * 24 + TURNOS[s.p.turno]));
      const volta = agenda.find((h) => h >= s.fim && (!s.v || h > s.v.hora));
      if (volta === undefined) return { texto: "Confirme com a equipe da sua clínica quando as sessões voltam ao normal.", acao: "equipe" };
      return { texto: `Sua próxima sessão na clínica ${d.origem.nome} está marcada para ${diaEHora(volta, rel)}, no seu horário de sempre.` };
    }

    case "levar":
      // Não há fonte oficial conferida sobre o que levar a cada sessão: manda confirmar com a equipe.
      return {
        texto: s.v
          ? `Cada clínica tem as suas regras sobre documentos e objetos. Confirme com a equipe da ${onde}, antes de ir.`
          : "Cada clínica tem as suas regras sobre documentos e objetos. Confirme com a equipe quando a sua vaga for marcada.",
        acao: "equipe",
      };

    case "faltar":
      return {
        texto: "Segundo o Ministério da Saúde, a hemodiálise é feita no mínimo 3 vezes por semana, e cada sessão dura de 3 a 4 horas. " +
          "Se você não puder ir, avise a equipe o quanto antes: toque em Falar com a equipe.",
        fonte: FONTES.hemodialise,
        acao: "equipe",
      };

    default:
      return { texto: "Não entendi. Escolha uma das perguntas." };
  }
}
