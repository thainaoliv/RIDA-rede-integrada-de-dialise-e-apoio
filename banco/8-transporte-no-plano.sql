-- Transporte incluído pela coordenação (decisão de 20/12/2026): quando o paciente pede
-- transporte, a coordenação pode incluí-lo no plano. O cálculo passa a contar 60 minutos de
-- preparo e mostra a hora de saída. Guarda os códigos dos pacientes separados por vírgula
-- (por exemplo "006,009"); vazio quando ninguém foi incluído.
-- Rode no phpMyAdmin, com o banco ja selecionado, depois dos arquivos 1 a 7. Rode uma vez so.
SET NAMES utf8mb4;

ALTER TABLE planos ADD transporte TEXT NULL AFTER turno_extra;
