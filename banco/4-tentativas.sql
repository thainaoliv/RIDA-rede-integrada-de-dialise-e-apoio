-- Conta os erros de senha de cada usuario digitado.
-- Depois de 5 erros seguidos, entrar.php faz esperar 1 minuto.
-- Rode no phpMyAdmin, com o banco ja selecionado, depois dos outros tres arquivos.
SET NAMES utf8mb4;

CREATE TABLE tentativas (
  usuario VARCHAR(30) PRIMARY KEY,
  erros INT NOT NULL,
  ultima TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
