# Próxima Sessão: especificação

## 1. A ideia

Quando uma clínica de hemodiálise para, o sistema encontra o melhor lugar para cada paciente continuar o tratamento. E avisa antes, quando um aviso de água, energia, chuva ou estrada mostra risco.

- **Quem usa:** a coordenação de saúde e cada clínica, com login próprio.
- **Quem se beneficia:** pacientes e famílias.
- **Frase:** a IA lê o aviso, o cálculo monta o plano e a equipe decide.

## 2. Regras que não podem ser quebradas

1. Cidades reais (as 9 da Baixada Santista); clínicas, pacientes e avisos fictícios.
2. Toda tela mostra: "Simulação com dados fictícios. Não substitui um profissional de saúde."
3. Nada vale sem a aprovação da coordenação.
4. O prazo de 72 horas aparece como exemplo, ainda não validado por nefrologista.
5. O site funciona sem banco e sem IA: só perde o que depende deles.

## 3. Como o plano decide

Uma vaga só serve se:
- a clínica está funcionando e fica a até 80 km;
- passaram pelo menos 24 horas desde a última sessão;
- dá tempo de preparar, viajar e chegar 30 minutos antes.

**Transporte.** O tempo de viagem é estimado: distância em linha reta, mais 40%, a 35 km/h. Quem precisa de transporte exige 60 minutos de preparo; os outros, 30. A tela mostra a hora de saída.

**Ordem de importância:**
1. Ninguém sem vaga.
2. Prioridade marcada pela equipe de saúde.
3. Quem já passou do prazo, ou está a 12 horas disso.
4. Menos gente passando do prazo.
5. Viagem menor. Acima de 25 km só para evitar atraso, e isso pesa mais para quem tem prioridade ou precisa de transporte.

**Gravidade.** O sistema não avalia gravidade nem pergunta sintomas. Ele só recebe a marca de prioridade que um profissional de saúde colocou. Emergência não entra na fila: é 192.

**Quem decide.** Decisão de 19/12/2026: a coordenação regional cuida da rede toda. A unidade avisa e pede (parada, vagas, "não veio", pedido de troca); só a coordenação monta o plano, aprova e troca vagas. Assim duas clínicas nunca disputam a mesma vaga e fica claro quem decidiu.

**A mais perto?** Só quando dá para todos. Se todos vão para a mais perto, ela lota e mais gente atrasa.

**Por que o item 3 existe.** Na primeira versão, o cálculo abandonava quem já tinha faltado, porque essa pessoa já contava como atrasada. Um paciente chegava a 211 horas de espera. A regra nova aumenta um pouco o total de atrasados, mas ninguém é deixado para o fim. Contar isso no README.

Horas contadas a partir da segunda-feira, 0h, da semana anterior. Desde 20/12/2026, "agora" é a data e a hora de verdade (horário de Brasília), arredondada para a hora cheia de cima; a semana de pacientes de exemplo se repete toda semana. Nos testes, "agora" fica fixo em quinta, 10h (250). Função para a tela: 256 vira "quinta, 16h"; com o relógio, "quinta, 24/12, 16h". O relógio fica em `site/js/tempo.js` e, igual, em `site/api/dados.php`.

## 4. Telas

Modelos em `telas/`. Tudo funciona no celular e no teclado. 

O projeto tem duas partes:

| Parte | Para quem | Acesso |
|---|---|---|
| Sistema: Rede, Pacientes, Unidades, Avisos e Minha unidade | Coordenação e clínicas | Login |
| Página do paciente | Paciente | Link com código sorteado, sem senha |

Decisão de 19/12/2026: não há site público. O endereço principal abre o sistema (o login, a partir da etapa 4). O sistema tem menu à esquerda.

### 4.1 Endereço principal
- `site/index.html` leva direto ao sistema. Até a etapa 4 abre a Rede; depois, o login.
- Decisão de 19/12/2026: as páginas Exemplo e Análise geral saíram. O SIRA é ferramenta de trabalho. `desafio.json` fica só para os testes do cálculo e `resultados.json` para o README.

### 4.2 Rede (`sistema-2-rede`): só coordenação
- Começa com tudo funcionando. A pessoa toca em uma ou mais clínicas do mapa para parar, ou escolhe na lista, e escolhe no calendário o período: **De** e **Até**, com o atalho "Só hoje". A parada começa de hoje até daqui a 3 dias e dura no máximo 3 dias (o cálculo só remaneja a próxima sessão de cada paciente). Se começa hoje, conta a partir de agora; se começa outro dia, a partir das 0h desse dia, e até lá tudo funciona normal. Sem campo de hora: a diálise é por turno (6h, 11h e 16h). O servidor confere as datas de novo.
- Usa o mapa real de `site/js/mapa.js`. Se as ruas não carregarem, cidades e números continuam aparecendo.
- Não pode haver `Referrer-Policy: no-referrer` no site: o OpenStreetMap recusa as imagens.
- Mostra o plano: linhas até as clínicas que recebem, quantos vão para cada uma, quantos ficam no prazo e quantos atrasam. Quem ficar sem vaga aparece em vermelho, com destaque.
- Turno extra: usa `turnosExtras`. Só aparece se melhorar o plano.
- Ao parar uma clínica, a coordenação escolhe o motivo em uma lista: falta de água, falta de energia, máquina com defeito, chuva ou estrada, obra ou outro. Decisão de 20/12/2026: "Outro" abre um campo de texto curto (até 120 letras), com o aviso "Não escreva nome, CPF, endereço ou sintoma de paciente." A equipe é orientada antes de usar o sistema. (Etapa 5.)
- "Aprovar plano" salva no banco, com o motivo, e libera os avisos. "Recomeçar" volta ao início.
- Cenário de exemplo: Santos parada por 3 dias a partir de hoje. Na quinta, 10h, são 59 pacientes (conferido nos testes); em outro dia e hora, o número muda.

### 4.3 Pacientes (`sistema-3-pacientes`): só coordenação
- Uma linha por paciente: código, marca (prioridade ou já passou do prazo), semana, cidade, distância, viagem, horário e saída do transporte.
- Primeiro os que já passaram do prazo, depois prioridade, depois por horário. Mostrar 10 por página. Abas: Todos, Atrasados, Com transporte e Pedidos de ajuda.
- A coordenação pode trocar a vaga por outra que sirva. Os números são recalculados.
- "Pedidos de ajuda" abre a lista de pedidos, com a origem e o botão "Atendido": vindos do paciente (chatbot), "Não veio" e "Pedido de troca" vindos da clínica que recebe. A coordenação resolve trocando a vaga.
  - Cada pedido mostra o paciente, o motivo, quem pediu (o paciente, nas Dúvidas, ou a clínica que recebe), quando e a sessão. Os que esperam vêm primeiro, do mais novo ao mais antigo; o número da aba conta só os que esperam.
  - "Trocar" abre a mesma troca de vaga da lista de pacientes; "Atendido" tira o pedido da espera. A lista é lida de novo a cada vez que a aba é aberta.
  - Pedido de transporte (decisão de 20/12/2026): "Incluir transporte" faz o paciente contar como quem precisa de transporte (60 minutos de preparo, viagem pesando mais e hora de saída) e refaz o plano; "Tirar transporte" e "Desfazer" voltam atrás. O plano precisa ser aprovado de novo na Rede; aí a página do paciente e o chatbot mostram a hora em que o transporte sai. O cadastro do paciente não muda: vale só para este plano.
  - Pedido de um plano que já foi substituído aparece com a marca "Plano anterior". Cada coordenação só vê e marca os pedidos da própria simulação.
- Decisão de 20/12/2026: a parada montada fica na memória da aba. Em aba nova ou depois de "Sair", Rede, Pacientes e Unidades abrem o último plano aprovado (clínicas, datas, motivo, turno extra, trocas e transporte incluído), se a parada ainda não acabou. "Recomeçar" limpa de propósito.
- "Ver como paciente" abre, em outra aba, a mensagem simulada com o link daquele paciente. Só aparece quando o plano da tela é o aprovado, porque o código do link é sorteado na aprovação.

### 4.4 Avisos (`sistema-4-avisos`): só coordenação
- Os avisos chegam sozinhos. "Receber outro aviso" traz o próximo de `site/dados/avisos.json`. Ninguém digita texto.
- A IA devolve os campos e os trechos que usou, e a tela destaca esses trechos no texto original.
- O sistema, não a IA, encontra as clínicas da cidade e conta as sessões no horário: "22 sessões podem ser afetadas". Nunca "canceladas".
- Uma sessão de 4 horas é afetada se qualquer parte dela cair no período do aviso. Sessões que começaram antes de "agora" (quinta, 10h) contam como já feitas e ficam de fora. No exemplo, entram as de 11h e 16h: 22.
- Avisos de estrada mostram as clínicas com acesso difícil, sem dizer que pararam.
- Parada informada por uma unidade também aparece aqui, marcada como "Informado pela clínica". Não passa pela IA.
- "Preparar plano" abre a Rede com essa clínica marcada. "Descartar" arquiva.
- Como ficou (20/12/2026):
  - Tela `avisos.html`, no menu da coordenação. Os avisos chegam na ordem de `avisos.json` e ficam por simulação (`banco/9-avisos.sql`, tabela `avisos_recebidos`), via `api/avisos.php`. O gabarito nunca sai do servidor.
  - Os avisos dizem só o dia da semana: vale o próximo dia com esse nome, a contar de hoje, e a tela mostra a data. Sem previsão de fim, conta até o fim do dia em que começa.
  - A contagem vem do cadastro de cada clínica (`sessoesNoAviso` em `site/js/avisos.js`). O exemplo da quinta, 10h, dá 22 sessões na Ipê (teste em `tests/avisos.test.js`).
  - "Preparar plano" leva as clínicas das cidades, as datas e o motivo (chuva e estrada viram "Chuva ou estrada"). Se as datas não cabem nas regras da Rede (começar em até 3 dias), o botão fica desligado e a tela diz por quê.
  - A leitura gravada aparece como "Leitura gravada, feita antes pela mesma IA", com o motivo de a IA não ter sido usada.
  - Parada informada pela clínica: aparece enquanto nenhum plano aprovado a cobre. Não tem "Descartar".

### 4.5 Unidades: só coordenação
- Uma linha por clínica: cidade e nome, situação (funcionando, parada ou recebe N pacientes, pelo plano montado na Rede), pacientes, máquinas, lotação, lugares livres, quantos precisam de transporte, quantos têm prioridade e quantos faltaram na última sessão.
- Um lugar é uma máquina em um turno, nos 3 dias do grupo. Pacientes + lugares livres = máquinas × 6.
- Ao tocar em uma clínica, o detalhe dela: agenda da semana (dia × turno, ocupados e livres) e a lista de pacientes (código, dias, turno, transporte, prioridade, falta). Paciente é só código.
- A mesma visão, só com a própria clínica, serve de base para Minha unidade (4.8).
- **Histórico de paradas** (aba, etapa 5): uma linha por plano aprovado e por parada informada, da mais recente para a mais antiga: data, clínica, motivo, duração, quem informou (clínica ou coordenação), pacientes afetados e atrasados no plano aprovado.
  - Como ficou (20/12/2026): abas "Clínicas" e "Histórico de paradas" (endereço `unidades.html#historico`). Colunas: data (da aprovação ou do aviso), clínica, período, duração, motivo, quem informou, afetados, atrasados e situação: "Em vigor" (o plano mais novo), "Substituído" ou "Informada". Lido de `historico.php` a cada vez que a aba é aberta.

### 4.6 Paciente (`paciente-1` a `paciente-3`)
- Abre por um link com código sorteado. Mostra hora, cidade, clínica, semana e saída do transporte.
- "Vou conseguir ir" e "Preciso de ajuda" salvam a resposta. Paciente sem vaga vê que a equipe vai entrar em contato.
- Se a coordenação aprovar um plano novo, o link antigo avisa que foi substituído e não aceita mais resposta.
- **Chatbot:**
  - Formato de conversa, aberto pela página do paciente. A pessoa toca em uma pergunta pronta e a resposta aparece como mensagem. Não há campo de texto livre e não usa IA.
  - Abre pelo botão "Tirar dúvidas" e também depois de "Preciso de ajuda".
  - Perguntas (decisão de 20/12/2026): "Onde vai ser a minha sessão?", "Que horas preciso chegar?", "Preciso de transporte. Como peço?", "Por que a minha sessão mudou?", "Quando volto para a minha clínica?", "O que preciso levar?", "E se eu não puder ir?".
  - Onde, horário, transporte, por que mudou (clínica, datas e motivo da parada) e quando volta (primeira sessão na clínica de origem depois do fim da parada) são respondidos com os dados da sessão daquele paciente. Sem transporte combinado, a resposta oferece "Pedir transporte", que cria um pedido com o motivo transporte.
  - "O que preciso levar?" e "E se eu não puder ir?" usam orientações de fontes oficiais de saúde, com o link da fonte na resposta. Sem fonte, a resposta manda confirmar com a equipe da clínica. Fontes conferidas em 20/12/2026 (lista em `site/js/conversa.js`): para "E se eu não puder ir?", a página "Hemodiálise" do Ministério da Saúde (bvsms.saude.gov.br/hemodialise), que diz "no mínimo 3 vezes por semana" e "aproximadamente 3-4 horas". Para "O que preciso levar?" não foi achada fonte oficial: a resposta manda confirmar com a equipe.
  - "Falar com a equipe" pede o motivo em uma lista (transporte, horário, distância, outro) e cria um pedido na tela Pacientes da coordenação. Um pedido aberto por paciente: se já há um esperando, a conversa avisa e não cria outro. Link de plano substituído não cria pedido.
  - "Estou passando mal" mostra na hora para ligar 192 e não cria pedido.
  - Sempre visível: "Não substitui um profissional de saúde."
- A mensagem de celular é uma simulação. Nada é enviado.

### 4.7 Entrar (`sistema-1-entrar`)
- Usuário e senha. Erro sempre com a mesma mensagem: "Usuário ou senha incorretos."
- "Mostrar" deixa ver a senha digitada. "Lembrar meu usuário" guarda só o usuário no navegador, nunca a senha. "Esqueci minha senha" explica que a senha nova é pedida à coordenação regional (o sistema não tem e-mail).
- Contas de demonstração na própria tela, com o botão "Usar esta conta", que preenche e entra.
- Quem abre uma página do sistema sem login vai para esta tela.

### 4.8 Minha unidade (`sistema-5-unidade`): só a própria clínica
- **Pacientes que vão chegar**, depois que a coordenação aprova o plano: código, sessão, hora de chegada, transporte e prioridade.
  - **"Não veio"**: depois do horário da sessão, a clínica marca o paciente. Vira pedido para a coordenação trocar a vaga.
  - **"Pedir troca"**: a clínica escolhe o motivo em uma lista (vaga não serve mais, transporte, horário, outro) e o pedido vai para a coordenação. A clínica não troca sozinha.
- **Vagas que podemos oferecer:** a unidade muda a quantidade e salva. O próximo plano usa o número novo. Se já houver plano aprovado, as vagas usadas não podem ser retiradas.
- **Informar parada:** escolhe o período no mesmo calendário da Rede (De, Até e "Só hoje") e o motivo (falta de água, falta de energia, máquina com defeito, chuva ou estrada, obra ou outro, com o mesmo campo de texto da Rede) e confirma. Vira aviso para a coordenação, com o motivo. Decisão de 21/12/2026: se a clínica informa de novo, a mais recente substitui as anteriores dela (Rede e Avisos mostram só a mais recente; Minha unidade e o histórico marcam a antiga como substituída), e o formulário abre com as datas da que vale agora. Se a clínica corrige depois de a coordenação aprovar o plano, a correção volta a aparecer na Rede e em Avisos com "Preparar plano", e Minha unidade mostra só a interrupção atual (datas e motivo novos), avisando que a coordenação ainda vai aprovar o plano novo.
- Como ficou (20/12/2026):
  - No topo: cidade, máquinas e a situação (funcionando, parada no plano aprovado ou parada informada que ainda não acabou).
  - Chegadas: pelo último plano aprovado da simulação. Chegada = 30 minutos antes da sessão. Cada paciente tem no máximo um pedido da clínica esperando; depois de pedir, a linha mostra "pedido enviado".
  - Vagas: por turno (6h, 11h e 16h) e por grupo de dias (seg/qua/sex e ter/qui/sáb), como ficam no banco. Máximo = máquinas menos os pacientes da clínica naquele turno (nos dados de exemplo, é o número inicial: a clínica só pode diminuir a oferta e voltar a ela). Mínimo = as vagas daquele turno que o plano aprovado ainda vai usar.
  - Decisão de 20/12/2026: uma linha por dias e turno, com "Lugares livres" (máquinas que sobram depois dos pacientes da clínica), "Reservados pela parada" (código do paciente e dia) e o campo "Oferecer". Oferecer menos que o reservado mostra quem está reservado e manda pedir a troca à coordenação.
  - A parada informada aparece na lista "Paradas já informadas". Decisão de 20/12/2026: até a tela Avisos existir (etapa 6), a coordenação a vê no topo da Rede, em "Paradas informadas pelas clínicas", com o botão "Preparar plano", que marca a clínica, as datas e o motivo. Sai da lista quando um plano aprovado cobre essa clínica nessas datas ou quando a parada acaba. Lida em `historico.php`.

### 4.9 Quem pode o quê

| Ação | Coordenação | Unidade | Paciente |
|---|---|---|---|
| Ver a rede e todos os pacientes | Sim | Não | Não |
| Montar e aprovar plano | Sim | Não | Não |
| Ver quem vai chegar | Todas | Só a sua | Não |
| Mudar vagas e informar parada | Não | Só a sua | Não |
| Trocar vaga de paciente | Sim | Não, só pede | Não |
| Marcar "não veio" | Não | Só a sua | Não |
| Ver histórico de paradas | Sim | Não | Não |
| Ver a própria sessão e responder | Não | Não | Pelo link |

## 5. Servidor (PHP)

Arquivos em `site/api/`. Resposta sempre em JSON. Cada visitante tem uma simulação própria, com código sorteado e guardado em cookie. Ela continua a mesma ao trocar de conta, para a pessoa aprovar como coordenação e depois ver como clínica.

| Arquivo | O que faz |
|---|---|
| `entrar.php` | Confere usuário e senha e abre a sessão |
| `sair.php` | Fecha a sessão da conta |
| `eu.php` | Diz quem está logado; as telas perguntam aqui antes de abrir |
| `unidade.php` | Mostra chegadas e vagas da clínica da sessão, salva vagas e parada (com motivo), marca "não veio" e pede troca |
| `rede.php` | Devolve clínicas, pacientes e vagas do banco, no formato de `rede.json` |
| `simulacao.php` | Dá a cada visitante uma simulação própria (código sorteado em cookie) |
| `dados.php` | Lê a rede do banco e confere a parada, numa cópia em PHP de parte de `montarParada` (testada contra o JavaScript em `tests/php.test.js`) |
| `plano.php` | Salva o plano aprovado (com motivo) e devolve os códigos dos links; também devolve o último aprovado. Um plano novo passa a valer no lugar do anterior; os antigos ficam para o histórico |
| `sessao.php` | Mostra uma sessão pelo código e salva a resposta |
| `pedidos.php` | Cria, lista e marca pedidos |
| `historico.php` | Lista as paradas aprovadas e informadas, só para a coordenação |
| `aviso.php` | Recebe o id de um aviso e devolve a leitura da IA |

- **Login:** `password_verify` para conferir a senha e `session_regenerate_id(true)` ao entrar. Cookie com `HttpOnly`, `Secure` e `SameSite=Lax`.
- **Permissão:** cada arquivo confere o perfil no servidor. Esconder o botão na tela não basta. A clínica vem da sessão, nunca do que o navegador envia.
- Depois de 5 erros seguidos, espera de 1 minuto. Os erros ficam na tabela `tentativas` (`banco/4-tentativas.sql`).
- Banco (etapa 5, `banco/5-motivos-e-pedidos.sql`): coluna `ordem` em `clinicas` (mesma ordem de `rede.json`, para o cálculo dar o mesmo resultado); coluna `motivo` em `planos` e `paradas_informadas` (e `motivo_texto`, em `banco/6-motivo-outro.sql`); em `planos`, também `afetados`, `atrasados` e `turno_extra`; em `pedidos`, a origem (paciente ou clínica) e os motivos novos "não veio" e "troca". Em `banco/8-transporte-no-plano.sql`, a coluna `transporte` em `planos`: os pacientes a quem a coordenação incluiu transporte. O servidor confere que a clínica só marca "não veio" ou pede troca para paciente que vai chegar nela.
- Banco (etapa 6, `banco/9-avisos.sql`): tabela `avisos_recebidos`, com os avisos que chegaram em cada simulação e se foram descartados.
- Banco (`banco/7-datas-da-parada.sql`): colunas `inicio` e `fim` (datas da parada) em `planos` e `paradas_informadas`; em `planos`, também `base` (a segunda-feira de onde as horas do plano são contadas). Ao mostrar um plano de outra semana, o servidor passa as horas para a base de hoje.
- Ao salvar o plano, o servidor confere se a vaga existe, se não foi usada duas vezes e se a clínica não está parada.
- Se o banco falhar, "Usar esta conta" abre o modo demonstração com `site/dados/rede.json` e avisa: "Modo sem banco: nada será salvo."
- `rede.json` é público de propósito, porque tudo nele é inventado. Em um sistema real esse arquivo não existiria. Dizer isso no README.
- Conexão e chave ficam em um arquivo PHP acima de `public_html`. Criar `site/api/config.exemplo.php` sem valores reais.

## 6. IA

`aviso.php` manda para a API do Gemini só o texto do aviso e devolve:

```json
{"risco": "agua|energia|chuva|estrada|nenhum", "cidades": ["Santos"],
 "inicio": {"dia": "quinta", "hora": 8}, "fim": {"dia": "quinta", "hora": 20},
 "trechos": ["manutenção na rede de água", "Gonzaga, em Santos"]}
```

- `fim` pode ser nulo. Aviso cancelado ou sem interrupção é "nenhum".
- O servidor confere: risco da lista, cidades da rede, hora de 0 a 24 e trechos que existem no texto original. O que não passar é recusado.
- A resposta fica em `leituras`, então cada aviso só é lido uma vez. Isso limita o custo.
- O servidor só aceita ids de `avisos.json`. Espera no máximo 15 segundos.
- Conferir o formato da chamada e o nome do modelo na documentação oficial, no momento de programar.
- **Plano B:** `site/dados/leituras-gravadas.json`, criado a partir de leituras reais da IA. A tela diz "leitura gravada".
- **Medição:** `python/medir_ia.py` compara a leitura dos 12 avisos com o gabarito e mostra quantos estão certos. O README traz o número real, mesmo que seja ruim.
- Como ficou (20/12/2026):
  - Modelo `gemini-3.5-flash-lite` (estável; o `gemini-3.8-flash` foi trocado em 20/12/2026 porque respondia com 503 ou passava de 15 s), pela API `generateContent` com `x-goog-api-key` no cabeçalho, `temperature` 0 e `responseJsonSchema`. As instruções e o esquema ficam em `site/dados/pedido-ia.json`, usado pelo PHP e pelo Python.
  - A chave fica no campo `chave_ia` do `sira-config.php`. Sem ela, vale a leitura gravada. O campo `modelo_ia`, opcional, troca o modelo sem mexer no código.
  - A conferência fica em `site/api/leitura.php`, e uma cópia em Python está em `medir_ia.py`. Risco "nenhum" zera cidades, início e fim. A leitura gravada passa pela mesma conferência.
  - `python python/medir_ia.py --ler` pede a chave sem mostrá-la (ou lê `GEMINI_API_KEY`), lê os 12 avisos e grava `leituras-gravadas.json`. Um aviso conta como certo quando risco, cidades, início e fim batem com o gabarito.

## 7. Resultados já calculados

Média de 1.000 paradas de três dias em cada lotação. Pacientes que passam de 72 horas:

| Método | 75% | 85% | 92% |
|---|---|---|---|
| Todos na mais perto | 23,9 | 30,8 | 35,4 |
| Todos na primeira vaga | 7,2 | 14,1 | 27,5 |
| Quem espera há mais tempo primeiro | 5,3 | 12,7 | 31,5 |
| **Plano do grupo** | **4,9** | **8,6** | **22,1** |
| Total de afetados | 38,6 | 44,7 | 47,8 |

Se qualquer regra mudar, estes números mudam. A fonte é sempre `site/dados/resultados.json`.

## 8. README

1. Frase, imagem do mapa e link do site.
2. O problema, com fontes.
3. Como funciona, com o exemplo dos pacientes A e B.
4. Resultados e o comando que os gera.
5. A falha que encontramos e corrigimos (seção 3).
6. Como usamos IA e quantos avisos ela leu certo.
7. Tecnologias, como rodar e como testar.
8. Dados fictícios, privacidade e segurança.
9. Limites e próximos passos.

**Limites:** rede inventada; só a próxima sessão de cada paciente; tempo de viagem estimado em linha reta; regras não validadas por especialistas; não sabemos como as equipes trabalham hoje; depende de as clínicas atualizarem as vagas; avisos simulados. A otimização para diálise já existe em pesquisas; a contribuição é a ferramenta.

## 9. Fora do projeto

Cadastro de contas, recuperação de senha, envio real de mensagem, rotas reais, outras regiões, chatbot com texto livre e qualquer dado real de paciente.
