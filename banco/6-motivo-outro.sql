-- Motivo "Outro": texto curto escrito pela equipe (decisão de 20/12/2026).
-- A equipe é orientada a nunca escrever nome, CPF, endereço ou sintoma de paciente.
-- Rode no phpMyAdmin, com o banco ja selecionado, depois dos arquivos 1 a 5. Rode uma vez so.
SET NAMES utf8mb4;

ALTER TABLE planos ADD motivo_texto VARCHAR(120) NULL AFTER motivo;
ALTER TABLE paradas_informadas ADD motivo_texto VARCHAR(120) NULL AFTER motivo;
