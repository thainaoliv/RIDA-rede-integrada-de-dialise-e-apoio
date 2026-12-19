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

**A mais perto?** Só quando dá para todos. Se todos vão para a mais perto, ela lota e mais gente atrasa.

**Por que o item 3 existe.** Na primeira versão, o cálculo abandonava quem já tinha faltado, porque essa pessoa já contava como atrasada. Um paciente chegava a 211 horas de espera. A regra nova aumenta um pouco o total de atrasados, mas ninguém é deixado para o fim. Contar isso no README.

Horas contadas a partir da segunda-feira, 0h, da semana anterior. "Agora" é sempre quinta, 10h (250). Função para a tela: 256 vira "quinta, 16h".

## 4. Telas

Modelos em `telas/`. Tudo funciona no celular e no teclado. 

O projeto tem três partes:

| Parte | Para quem | Acesso |
|---|---|---|
| Site público: Exemplo e Análise | Quem quer conhecer ou avaliar | Livre |
| Sistema: Rede, Pacientes, Avisos e Minha unidade | Coordenação e clínicas | Login |
| Página do paciente | Paciente | Link com código sorteado, sem senha |

O site público tem menu no alto. O sistema tem menu à esquerda. A Análise não aparece dentro do sistema.

### 4.1 Exemplo: página inicial do site público
Decisão de 19/12/2026: substitui o desafio manual dos modelos `publico-1-desafio` e `publico-2-comparacao`. O SIRA é ferramenta de trabalho: ninguém escolhe vaga à mão.
- Dados em `site/dados/desafio.json`: 10 pacientes, 12 vagas, 3 clínicas.
- O sistema monta o plano sozinho com `planoGrupo` e mostra o resultado.
- Resumo calculado com `medir`: pacientes, no prazo, atrasados e sem vaga.
- Uma linha por paciente: código, semana, prazo, nova vaga (clínica, cidade e horário), distância e situação. Quem atrasa vem primeiro.
- O sistema deixa 1 atrasado. Explicar em uma frase: "Com uma vaga a mais na quinta à noite, ninguém atrasaria."
- Dizer que o caso foi escolhido por ser difícil e que o sistema sugere e a equipe de saúde decide.

### 4.2 Rede (`sistema-2-rede`): só coordenação
- Começa com tudo funcionando. A pessoa toca em uma ou mais clínicas do mapa para parar, ou escolhe na lista, e define "só hoje" ou "3 dias".
- Usa o mapa real de `site/js/mapa.js`. Se as ruas não carregarem, cidades e números continuam aparecendo.
- Não pode haver `Referrer-Policy: no-referrer` no site: o OpenStreetMap recusa as imagens.
- Mostra o plano: linhas até as clínicas que recebem, quantos vão para cada uma, quantos ficam no prazo e quantos atrasam. Quem ficar sem vaga aparece em vermelho, com destaque.
- Turno extra: usa `turnosExtras`. Só aparece se melhorar o plano.
- "Aprovar plano" salva no banco e libera os avisos. "Recomeçar" volta ao início.
- Cenário de exemplo: Santos parada por 3 dias, com 59 pacientes.

### 4.3 Pacientes (`sistema-3-pacientes`): só coordenação
- Uma linha por paciente: código, marca (prioridade ou já passou do prazo), semana, cidade, distância, viagem, horário e saída do transporte.
- Primeiro os que já passaram do prazo, depois prioridade, depois por horário. Mostrar 10 por página. Abas: Todos, Atrasados, Com transporte e Pedidos de ajuda.
- A coordenação pode trocar a vaga por outra que sirva. Os números são recalculados.
- "Pedidos de ajuda" abre a lista vinda da página do paciente, com o botão "Atendido".
- "Ver como paciente" abre a mensagem simulada.

### 4.4 Avisos (`sistema-4-avisos`): só coordenação
- Os avisos chegam sozinhos. "Receber outro aviso" traz o próximo de `site/dados/avisos.json`. Ninguém digita texto.
- A IA devolve os campos e os trechos que usou, e a tela destaca esses trechos no texto original.
- O sistema, não a IA, encontra as clínicas da cidade e conta as sessões no horário: "22 sessões podem ser afetadas". Nunca "canceladas".
- Uma sessão de 4 horas é afetada se qualquer parte dela cair no período do aviso. Sessões que começaram antes de "agora" (quinta, 10h) contam como já feitas e ficam de fora. No exemplo, entram as de 11h e 16h: 22.
- Avisos de estrada mostram as clínicas com acesso difícil, sem dizer que pararam.
- Parada informada por uma unidade também aparece aqui, marcada como "Informado pela clínica". Não passa pela IA.
- "Preparar plano" abre a Rede com essa clínica marcada. "Descartar" arquiva.

### 4.5 Análise (`publico-3-analise`): site público
- Mostra o resultado geral das simulações. Não é ferramenta de trabalho.
- Lê `site/dados/resultados.json`. Uma tabela com barras: quantos passam do prazo em cada método e a maior espera.
- Quatro linhas: todos na mais perto, todos na primeira vaga, quem espera há mais tempo primeiro e o plano do sistema.
- A lista "Lotação da rede" troca entre 75%, 85% e 92%. Incluir onde o ganho é pequeno.

### 4.6 Paciente (`paciente-1` a `paciente-3`)
- Abre por um link com código sorteado. Mostra hora, cidade, clínica, semana e saída do transporte.
- "Vou conseguir ir" e "Preciso de ajuda" salvam a resposta.
- **Chatbot:**
  - Formato de conversa, aberto pela página do paciente. A pessoa toca em uma pergunta pronta e a resposta aparece como mensagem. Não há campo de texto livre e não usa IA.
  - Perguntas: "Onde vai ser a minha sessão?", "Que horas preciso chegar?", "Como funciona o transporte?", "O que preciso levar?", "E se eu não puder ir?".
  - Onde, horário e transporte são respondidos com os dados da sessão daquele paciente.
  - "O que preciso levar?" e "E se eu não puder ir?" usam orientações de fontes oficiais de saúde, com o link da fonte na resposta. Sem fonte, a resposta manda confirmar com a equipe da clínica.
  - "Falar com a equipe" pede o motivo em uma lista (transporte, horário, distância, outro) e cria um pedido na tela Pacientes da coordenação.
  - "Estou passando mal" mostra na hora para ligar 192 e não cria pedido.
  - Sempre visível: "Não substitui um profissional de saúde."
- A mensagem de celular é uma simulação. Nada é enviado.

### 4.7 Entrar (`sistema-1-entrar`)
- Usuário e senha. Erro sempre com a mesma mensagem: "Usuário ou senha incorretos."
- Contas de demonstração na própria tela, com o botão "Usar esta conta", que preenche e entra.
- Quem abre uma página do sistema sem login vai para esta tela.

### 4.8 Minha unidade (`sistema-5-unidade`): só a própria clínica
- **Pacientes que vão chegar**, depois que a coordenação aprova o plano: código, sessão, hora de chegada, transporte e prioridade.
- **Vagas que podemos oferecer:** a unidade muda a quantidade e salva. O próximo plano usa o número novo. Se já houver plano aprovado, as vagas usadas não podem ser retiradas.
- **Informar parada:** escolhe "só hoje" ou "3 dias" e confirma. Vira aviso para a coordenação.

### 4.9 Quem pode o quê

| Ação | Coordenação | Unidade | Paciente |
|---|---|---|---|
| Ver a rede e todos os pacientes | Sim | Não | Não |
| Montar e aprovar plano | Sim | Não | Não |
| Ver quem vai chegar | Todas | Só a sua | Não |
| Mudar vagas e informar parada | Não | Só a sua | Não |
| Ver a própria sessão e responder | Não | Não | Pelo link |

## 5. Servidor (PHP)

Arquivos em `site/api/`. Resposta sempre em JSON. Cada visitante tem uma simulação própria, com código sorteado e guardado em cookie. Ela continua a mesma ao trocar de conta, para a pessoa aprovar como coordenação e depois ver como clínica.

| Arquivo | O que faz |
|---|---|
| `entrar.php` | Confere usuário e senha e abre a sessão |
| `sair.php` | Fecha a sessão da conta |
| `unidade.php` | Mostra chegadas e vagas da clínica da sessão, salva vagas e parada |
| `rede.php` | Devolve clínicas, pacientes e vagas do banco |
| `plano.php` | Salva o plano aprovado e devolve os códigos dos links |
| `sessao.php` | Mostra uma sessão pelo código e salva a resposta |
| `pedidos.php` | Cria, lista e marca pedidos |
| `aviso.php` | Recebe o id de um aviso e devolve a leitura da IA |

- **Login:** `password_verify` para conferir a senha e `session_regenerate_id(true)` ao entrar. Cookie com `HttpOnly`, `Secure` e `SameSite=Lax`.
- **Permissão:** cada arquivo confere o perfil no servidor. Esconder o botão na tela não basta. A clínica vem da sessão, nunca do que o navegador envia.
- Depois de 5 erros seguidos, espera de 1 minuto.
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
