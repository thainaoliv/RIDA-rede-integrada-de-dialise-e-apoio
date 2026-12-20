-- Datas da parada: a coordenação escolhe no calendário de quando até quando a clínica para
-- (decisão de 20/12/2026). base é a segunda-feira, 0h, da semana anterior: as horas do plano
-- (agora, sessoes_novas.hora) contam a partir dela. Nos planos antigos as três ficam vazias.
-- Rode no phpMyAdmin, com o banco ja selecionado, depois dos arquivos 1 a 6. Rode uma vez so.
SET NAMES utf8mb4;

ALTER TABLE planos
  ADD base DATE NULL AFTER duracao,
  ADD inicio DATE NULL AFTER base,
  ADD fim DATE NULL AFTER inicio;

ALTER TABLE paradas_informadas
  ADD inicio DATE NULL AFTER duracao,
  ADD fim DATE NULL AFTER inicio;
