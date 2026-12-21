-- Etapa 6: avisos que chegaram em cada simulação (tela Avisos).
-- Rode no phpMyAdmin, com o banco ja selecionado, depois dos arquivos 1 a 8.
-- O texto dos avisos fica em site/dados/avisos.json; aqui fica so quais chegaram e quais foram descartados.
SET NAMES utf8mb4;

CREATE TABLE avisos_recebidos (
  simulacao CHAR(32) NOT NULL,
  aviso VARCHAR(10) NOT NULL,
  situacao ENUM('novo', 'descartado') NOT NULL DEFAULT 'novo',
  recebido_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (simulacao, aviso),
  FOREIGN KEY (simulacao) REFERENCES simulacoes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
