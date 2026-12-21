-- Rode no phpMyAdmin, com o banco ja selecionado: primeiro este arquivo, depois 2-dados.sql, 3-contas.sql, 4-tentativas.sql, 5-motivos-e-pedidos.sql, 6-motivo-outro.sql, 7-datas-da-parada.sql, 8-transporte-no-plano.sql e 9-avisos.sql.
SET NAMES utf8mb4;

CREATE TABLE clinicas (
  id VARCHAR(20) PRIMARY KEY,
  nome VARCHAR(60) NOT NULL,
  cidade VARCHAR(60) NOT NULL,
  x DECIMAL(6,1) NOT NULL,
  y DECIMAL(6,1) NOT NULL,
  maquinas INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Paciente ficticio: so codigo. Nunca criar coluna de nome, CPF, endereco ou sintoma.
CREATE TABLE pacientes (
  id CHAR(3) PRIMARY KEY,
  clinica VARCHAR(20) NOT NULL,
  grupo TINYINT NOT NULL,
  turno TINYINT NOT NULL,
  x DECIMAL(6,1) NOT NULL,
  y DECIMAL(6,1) NOT NULL,
  faltou TINYINT(1) NOT NULL,
  prioridade TINYINT(1) NOT NULL,
  transporte TINYINT(1) NOT NULL,
  FOREIGN KEY (clinica) REFERENCES clinicas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE livres (
  clinica VARCHAR(20) NOT NULL,
  grupo TINYINT NOT NULL,
  turno TINYINT NOT NULL,
  quantidade INT NOT NULL,
  PRIMARY KEY (clinica, grupo, turno),
  FOREIGN KEY (clinica) REFERENCES clinicas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Cada visitante tem a propria simulacao. O codigo e sorteado no servidor.
CREATE TABLE simulacoes (
  id CHAR(32) PRIMARY KEY,
  criada_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE planos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  simulacao CHAR(32) NOT NULL,
  paradas VARCHAR(200) NOT NULL,
  agora INT NOT NULL,
  duracao INT NOT NULL,
  aprovado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (simulacao) REFERENCES simulacoes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Uma linha por paciente do plano. O codigo do link e sorteado, nunca o numero do paciente.
CREATE TABLE sessoes_novas (
  codigo CHAR(32) PRIMARY KEY,
  plano INT NOT NULL,
  paciente CHAR(3) NOT NULL,
  clinica VARCHAR(20) NULL,
  hora INT NULL,
  resposta ENUM('sem_resposta', 'vou', 'preciso_de_ajuda') NOT NULL DEFAULT 'sem_resposta',
  FOREIGN KEY (plano) REFERENCES planos (id) ON DELETE CASCADE,
  FOREIGN KEY (paciente) REFERENCES pacientes (id),
  FOREIGN KEY (clinica) REFERENCES clinicas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE pedidos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sessao CHAR(32) NOT NULL,
  motivo ENUM('transporte', 'horario', 'distancia', 'outro') NOT NULL,
  situacao ENUM('aguardando', 'atendido') NOT NULL DEFAULT 'aguardando',
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sessao) REFERENCES sessoes_novas (codigo) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Guarda a leitura da IA: cada aviso so e lido uma vez, o que limita o custo.
CREATE TABLE leituras (
  aviso VARCHAR(10) PRIMARY KEY,
  modelo VARCHAR(80) NOT NULL,
  resposta TEXT NOT NULL,
  criada_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Contas. A senha nunca e guardada, so o hash (um codigo que nao da para desfazer).
CREATE TABLE contas (
  usuario VARCHAR(30) PRIMARY KEY,
  perfil ENUM('coordenacao', 'unidade') NOT NULL,
  clinica VARCHAR(20) NULL,
  senha_hash VARCHAR(255) NOT NULL,
  FOREIGN KEY (clinica) REFERENCES clinicas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Vagas que a unidade mudou. Vale so dentro da simulacao do visitante.
CREATE TABLE vagas_alteradas (
  simulacao CHAR(32) NOT NULL,
  clinica VARCHAR(20) NOT NULL,
  grupo TINYINT NOT NULL,
  turno TINYINT NOT NULL,
  quantidade INT NOT NULL,
  PRIMARY KEY (simulacao, clinica, grupo, turno),
  FOREIGN KEY (simulacao) REFERENCES simulacoes (id) ON DELETE CASCADE,
  FOREIGN KEY (clinica) REFERENCES clinicas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Parada informada pela propria unidade. Aparece para a coordenacao em Avisos.
CREATE TABLE paradas_informadas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  simulacao CHAR(32) NOT NULL,
  clinica VARCHAR(20) NOT NULL,
  duracao INT NOT NULL,
  informada_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (simulacao) REFERENCES simulacoes (id) ON DELETE CASCADE,
  FOREIGN KEY (clinica) REFERENCES clinicas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
