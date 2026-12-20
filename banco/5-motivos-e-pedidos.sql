-- Etapa 5: motivo da parada, numeros do historico, turno extra e pedidos vindos da clinica.
-- Rode no phpMyAdmin, com o banco ja selecionado, depois dos arquivos 1 a 4.
-- ALTER TABLE acrescenta colunas em uma tabela que ja existe, sem apagar o que ha nela.
SET NAMES utf8mb4;

-- Ordem das clinicas, igual a de site/dados/rede.json. O calculo depende dela em caso de empate.
ALTER TABLE clinicas ADD ordem TINYINT NOT NULL DEFAULT 0;
UPDATE clinicas SET ordem = CASE id
  WHEN 'ipe' THEN 1 WHEN 'cedro' THEN 2 WHEN 'aroeira' THEN 3 WHEN 'pitanga' THEN 4 WHEN 'manaca' THEN 5
  WHEN 'embauba' THEN 6 WHEN 'caju' THEN 7 WHEN 'angico' THEN 8 WHEN 'jatoba' THEN 9 ELSE 99 END;

-- Plano aprovado: motivo (lista, sem texto livre), numeros para o historico e turno extra.
ALTER TABLE planos
  ADD motivo ENUM('agua', 'energia', 'maquina', 'chuva_estrada', 'obra', 'outro') NOT NULL DEFAULT 'outro',
  ADD afetados INT NOT NULL DEFAULT 0,
  ADD atrasados INT NOT NULL DEFAULT 0,
  ADD turno_extra VARCHAR(40) NULL;

-- Parada informada pela clinica: motivo.
ALTER TABLE paradas_informadas
  ADD motivo ENUM('agua', 'energia', 'maquina', 'chuva_estrada', 'obra', 'outro') NOT NULL DEFAULT 'outro';

-- Pedidos: de onde vieram e os motivos novos ("nao veio" e "vaga nao serve mais").
ALTER TABLE pedidos
  ADD origem ENUM('paciente', 'clinica') NOT NULL DEFAULT 'paciente' AFTER sessao,
  MODIFY motivo ENUM('transporte', 'horario', 'distancia', 'outro', 'nao_veio', 'vaga_nao_serve') NOT NULL;
