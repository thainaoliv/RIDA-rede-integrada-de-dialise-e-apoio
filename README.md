# ●●○ RIDA — Rede Integrada de Diálise e Apoio

**Quando uma clínica de hemodiálise para, o RIDA encontra um lugar para cada paciente continuar o tratamento. E avisa antes: quando a própria clínica informa uma interrupção ou quando um aviso de água, energia, chuva ou estrada mostra risco.**

> A IA lê o aviso, o cálculo monta o plano e a equipe decide.

**[▶ Abrir o RIDA](https://thainacurcinodeolive1797382708965.1450090.meusitehostgator.com.br/)** · entre pelo botão **"Usar esta conta"**, como *Coordenação regional* ou como *Clínica Cedro*.

[![testes](https://github.com/thainaoliv/RIDA-rede-integrada-de-dialise-e-apoio/actions/workflows/testes.yml/badge.svg)](https://github.com/thainaoliv/RIDA-rede-integrada-de-dialise-e-apoio/actions/workflows/testes.yml)

![Tela Rede do RIDA: mapa da Baixada Santista com a clínica de Santos interrompida, linhas até as clínicas que recebem os pacientes e o resumo do plano](docs/img/rede.png)

<sub>Tela Rede: a clínica de Santos com interrupção de 21/12 a 23/12/2026 por falta de água. As linhas mostram para onde vão os pacientes. Foto tirada na segunda, 21/12, às 20h. Os números mudam com o dia e a hora.</sub>

> ⚠️ **Simulação com dados fictícios. Não substitui um profissional de saúde.** Usamos a **Baixada Santista** como exemplo: as 9 cidades são reais, mas clínicas, pacientes e avisos são inventados.

---

## Sumário

1. [O problema](#1-o-problema)
2. [Como funciona](#2-como-funciona)
3. [Resultados](#3-resultados)
4. [Como usamos IA](#4-como-usamos-ia)
5. [Arquitetura](#5-arquitetura)
6. [Tecnologias, como rodar e como testar](#6-tecnologias-como-rodar-e-como-testar)
7. [Dados fictícios, privacidade e segurança](#7-dados-fictícios-privacidade-e-segurança)
8. [Fontes](#fontes)

**Conheça em 2 minutos:**
1. Abra o link e toque em **"Usar esta conta"** na *Coordenação regional*.
2. Na tela **Rede**, toque em **"Ver exemplo: Santos por 3 dias"**. Aparecem o mapa, os números e o plano sugerido.
3. Escolha o motivo e toque em **"Aprovar plano"**.
4. Em **Pacientes**, toque em **"Ver como paciente"**. Abre a mensagem que o paciente receberia, com a sessão nova e as dúvidas.
5. Em **Avisos**, toque em **"Receber outro aviso"** para ver a IA lendo um aviso.
6. Saia e entre como **Clínica Cedro**. Em *Minha unidade* aparecem os pacientes que vão chegar, e a clínica também pode **informar uma interrupção**, que chega à coordenação sem passar pela IA.

Cada visitante tem uma simulação própria, então você começa do zero e não mexe na de outra pessoa.

---

## 1. O problema

A hemodiálise faz parte do trabalho que os rins não conseguem mais fazer. Segundo o Ministério da Saúde, ela é feita "no mínimo 3 vezes por semana e cada uma tem duração de aproximadamente 3-4 horas" [[1]](#fontes). Em 1º de julho de 2024, cerca de **172.585 pessoas** faziam diálise no Brasil, pela estimativa do Censo Brasileiro de Diálise [[2]](#fontes).

Uma clínica de diálise depende de água tratada, energia e de que os pacientes consigam chegar. Quando uma dessas coisas falha, a sessão não pode simplesmente esperar:

- **Rio Grande do Sul, maio de 2024.** Com as enchentes, "46 das 54 clínicas de hemodiálise localizadas em 29 cidades afetadas pelas enchentes" enfrentavam "sérias dificuldades operacionais", segundo a associação dos centros de diálise (ABCDT, 8/5/2024) [[3]](#fontes). Em Pelotas, um hospital recebeu cerca de 20 pacientes de outras cidades e precisou "criar um turno extra de diálise exclusivos para eles" (Jornal do Comércio, 6/5/2024) [[4]](#fontes).
- **Grande São Paulo, 2015.** Na crise da água, clínicas ficaram sem abastecimento. "São necessárias quatro horas para a filtragem do sangue, mas pacientes só realizaram três" (Folha de S.Paulo, 2015) [[5]](#fontes).

Quando isso acontece, alguém precisa decidir em poucas horas **para onde vai cada paciente**, em qual horário e com qual transporte, sem que ninguém passe tempo demais sem sessão. É um quebra-cabeça: as vagas livres estão espalhadas pela região, e a melhor vaga para uma pessoa pode ser a única que serve para outra. O RIDA ajuda a montar esse plano, a avisar cada paciente e a acompanhar o que acontece depois.

Para mostrar o RIDA funcionando, usamos como exemplo a **Baixada Santista (SP)**: uma rede fictícia de 9 clínicas, uma em cada cidade da região (Santos, São Vicente, Praia Grande, Cubatão, Guarujá, Bertioga, Mongaguá, Itanhaém e Peruíbe).

---

## 2. Como funciona

### O caminho de uma interrupção

A interrupção chega à coordenação por **dois caminhos**:

1. **A própria clínica informa.** Em *Minha unidade*, a clínica avisa que vai parar, com as datas e o motivo. O aviso chega direto à coordenação, marcado como "Informado pela clínica". **Aqui não entra IA.**
2. **Chega um aviso de fora**, da companhia de água, da energia, da Defesa Civil ou da estrada. **Só neste caminho entra a IA:** ela lê o texto, e o sistema conta as sessões que podem ser afetadas.

Depois, o caminho é o mesmo para os dois:

```mermaid
flowchart LR
  c["<b>A clínica informa</b><br/>a interrupção<br/>(sem IA)"] --> plano
  a["<b>Aviso de fora</b><br/>água, energia,<br/>chuva ou estrada"] --> ia["<b>A IA lê o aviso</b><br/>e o sistema conta as<br/>sessões que podem<br/>ser afetadas"] --> plano
  plano["<b>A coordenação prepara o plano</b><br/>o cálculo distribui<br/>os pacientes no mapa"] --> ok["<b>A coordenação aprova</b><br/>cada paciente recebe um link<br/>com a sessão nova e o transporte"]
```

| Quem | O que faz no RIDA |
|---|---|
| **Coordenação regional** | Vê a rede inteira (**Rede**, **Pacientes**, **Unidades**, **Avisos**). Monta e aprova o plano, troca vagas e atende pedidos de ajuda. |
| **Clínica** | Vê só a própria unidade (**Minha unidade**): quem vai chegar, marca "não veio", pede troca, informa interrupção e diz quantas vagas pode oferecer. |
| **Paciente** | Abre um link, sem senha. Vê hora, clínica, cidade e saída do transporte, responde "Vou conseguir ir" ou "Preciso de ajuda" e tira dúvidas em uma conversa. |

A decisão é sempre da equipe: **o sistema sugere, a coordenação aprova**. Uma clínica nunca troca um paciente sozinha. Ela pede à coordenação, e assim duas clínicas nunca disputam a mesma vaga.

### Como o plano decide

Uma vaga só serve para um paciente se:
- a clínica está funcionando e fica a até 80 km;
- passaram pelo menos 24 horas desde a última sessão;
- dá tempo de preparar, viajar e chegar 30 minutos antes.

Quem precisa de transporte precisa de 60 minutos de preparo, e os outros, de 30. O tempo de viagem é uma estimativa: a distância em linha reta, mais 40%, a 35 km/h. A tela mostra a hora em que o transporte sai.

Entre as vagas que servem, o plano segue esta **ordem de importância**:
1. Ninguém sem vaga.
2. A prioridade marcada pela equipe de saúde.
3. Quem já passou do prazo, ou está a 12 horas disso.
4. Menos gente passando do prazo.
5. Viagem menor. Acima de 25 km, só para evitar atraso, e isso pesa mais para quem tem prioridade ou precisa de transporte.

O prazo usado é de **72 horas** entre uma sessão e outra. É **um exemplo**, ainda não validado por nefrologista.

O sistema **não avalia gravidade nem pergunta sintomas**. Ele só usa a marca de prioridade que um profissional de saúde colocou. Emergência não entra na fila: é **192**.

O plano também testa um **turno extra** (às 21h, em cada clínica, hoje e nos dois dias seguintes) e só o sugere se ele melhorar o plano.

### O exemplo dos pacientes A e B

É quinta-feira, 10h, e a clínica de A e B parou.
- **A** fez a última sessão há 20 horas.
- **B** fez a última sessão há 60 horas.
- Os dois moram a 3 km de uma clínica com duas vagas: **hoje, 16h** e **sexta, 16h**.

**Jeito simples** (cada um na clínica mais perto, ou na primeira vaga, por ordem de chegada):

| Paciente | Vaga | Tempo sem sessão | |
|---|---|---|---|
| A | hoje, 16h | 26 h | ✓ no prazo |
| B | sexta, 16h | **90 h** | ✕ passa 18 h do prazo |

**Plano do grupo** (o RIDA):

| Paciente | Vaga | Tempo sem sessão | |
|---|---|---|---|
| B | hoje, 16h | 66 h | ✓ no prazo |
| A | sexta, 16h | 50 h | ✓ no prazo |

**A melhor vaga para cada pessoa sozinha não é o melhor plano para o grupo.** A podia esperar, e B não podia. O cálculo olha todos os pacientes ao mesmo tempo antes de decidir (um problema de *atribuição*, resolvido de forma exata).

Os números saem do cálculo de verdade (`site/js/calculo.js`), e este caso é um dos testes automáticos (`tests/calculo.test.js`). Em um caso pequeno assim, o método "quem espera há mais tempo vai primeiro" também acerta. A diferença aparece quando a rede está cheia, como mostram os resultados abaixo.

---

## 3. Resultados

Comparamos quatro jeitos de distribuir os pacientes em **1.000 interrupções sorteadas de 3 dias** cada, em três níveis de lotação da rede. Em cada sorteio, uma clínica para, os pacientes chegam em ordem aleatória e os quatro métodos recebem as mesmas vagas.

**Pacientes que passam de 72 horas sem sessão (média por interrupção):**

| Método | Rede 75% cheia | 85% | 92% |
|---|---:|---:|---:|
| Todos na clínica mais perto | 23,9 | 30,8 | 35,4 |
| Todos na primeira vaga | 7,2 | 14,1 | 27,5 |
| Quem espera há mais tempo vai primeiro | 5,3 | 12,7 | 31,5 |
| **Plano do grupo (RIDA)** | **4,9** | **8,6** | **22,1** |
| *Total de pacientes afetados* | *38,6* | *44,7* | *47,8* |

Com a rede 92% cheia, o plano do grupo teve **o mesmo número de atrasados ou menos** que "quem espera há mais tempo" em 100% das interrupções, que "todos na mais perto" em 96,6% e que "primeira vaga" em 91%.

<details>
<summary><b>Outras medidas, com a rede 92% cheia</b>, incluindo onde o plano do grupo não é o melhor</summary>

| Método | Atrasados | Mais de 96 h | Com prioridade e atrasados | Maior espera (h) | Km somados | Sem vaga |
|---|---:|---:|---:|---:|---:|---:|
| Mais perto | 35,4 | 28,2 | 3,6 | 225,8 | 932,3 | 0,2 |
| Primeira vaga | 27,5 | 17,0 | 2,8 | 167,7 | 1.463,4 | 0,1 |
| Quem espera mais | 31,5 | **13,4** | 3,2 | **119,7** | 1.463,7 | 0,1 |
| **Plano do grupo** | **22,1** | 14,2 | **0,6** | 137,6 | 1.380,3 | 0,1 |

O plano do grupo protege muito mais quem tem prioridade marcada pela equipe (0,6 contra 2,8 a 3,6). Mas "quem espera mais" tem uma maior espera menor (119,7 h contra 137,6 h) e um pouco menos gente acima de 96 horas. Cada regra é uma escolha, e mostramos as duas faces.
</details>

**Como gerar de novo:**

```bash
pip install -r python/requirements.txt
python python/comparar.py      # grava site/dados/resultados.json
```

O sorteio usa uma semente fixa, então o mesmo código dá os mesmos números. Se qualquer regra mudar, estes números mudam. A fonte é sempre `site/dados/resultados.json`.

---

## 4. Como usamos IA

A IA (Google Gemini) tem **uma tarefa só**: ler o texto de um aviso que vem de fora (da companhia de água, da energia, da Defesa Civil ou da estrada) e devolver os campos em um formato fixo, junto com os trechos do texto que usou. Quando é a própria clínica que informa a interrupção, a IA não entra: a clínica já preenche as datas e o motivo.

Exemplo do que a IA devolve:

```json
{"risco": "agua", "cidades": ["Santos"],
 "inicio": {"dia": "quinta", "hora": 8}, "fim": {"dia": "quinta", "hora": 20},
 "trechos": ["manutenção na rede de água", "em Santos"]}
```

- **A IA não decide nada.** Quem acha as clínicas da cidade e conta as sessões no horário é o sistema, pelo cadastro: "22 sessões **podem ser afetadas**", nunca "canceladas".
- **O servidor confere tudo** o que a IA devolve: o risco precisa estar na lista, as cidades precisam ser da rede, as horas precisam estar entre 0 e 24 e os trechos precisam existir no texto original. O que não passar é recusado. A tela destaca os trechos no aviso, para a pessoa conferir.
- **Só o texto do aviso vai para a IA.** Nenhum dado de paciente.
- **Cada aviso é lido uma vez** e fica guardado no banco. Isso limita o custo. A espera máxima é de 15 segundos.
- **Plano B:** sem chave, sem internet ou com erro, a tela usa uma leitura gravada antes pela mesma IA e diz isso na tela.

**Quantos avisos ela leu certo:** **12 de 12** (risco, cidades, início e fim iguais ao gabarito), com o modelo `gemini-3.5-flash-lite`, cerca de 1 segundo por aviso. São 12 avisos fictícios escritos por nós, uma amostra pequena: isso não prova que a IA acerta avisos reais. Antes, o modelo `gemini-3.8-flash` respondia "muita demanda" ou passava de 15 segundos, e por isso trocamos.

```bash
python python/medir_ia.py          # compara as leituras gravadas com o gabarito
python python/medir_ia.py --ler    # pede leituras novas à IA (a chave é pedida na hora, sem aparecer)
```

---

## 5. Arquitetura

```mermaid
flowchart TB
  nav["<b>Navegador</b> (celular ou computador)<br/>telas em HTML, CSS e JavaScript<br/>o plano é calculado aqui: calculo.js e regras.js"]
  json["<b>Arquivos públicos</b><br/>site/dados/*.json<br/>rede, avisos e leituras gravadas"]
  api["<b>API em PHP 8</b> (HostGator)<br/>site/api/*.php<br/>login, perfil, plano, pedidos e avisos"]
  osm["<b>OpenStreetMap</b><br/>ruas do mapa (Leaflet)"]
  db[("<b>MariaDB / MySQL</b><br/>contas, clínicas, pacientes,<br/>planos, pedidos e leituras")]
  cfg[("<b>sira-config.php</b><br/>senha do banco<br/>e chave da IA,<br/>fora do public_html")]
  ia["<b>Gemini API</b><br/>lê o texto do aviso"]
  nav -. "modo sem banco" .-> json
  nav -- "pedidos em JSON" --> api
  nav -- "imagens do mapa" --> osm
  api --> db
  api -.-> cfg
  api -- "só o texto do aviso" --> ia
```

**Por que assim:**
- **O cálculo roda no navegador.** Ao tocar em uma clínica, o plano aparece na hora, sem esperar o servidor. Antes de salvar, o servidor confere de novo, com uma cópia em PHP da parte que monta a interrupção (`dados.php`), testada contra o JavaScript.
- **O PHP é a única porta para o banco e para a IA.** Cada arquivo da API confere a sessão e o perfil de quem pediu. A senha do banco e a chave da IA ficam no servidor, fora da pasta pública, e nunca chegam ao navegador.
- **Sem banco ou sem IA, o site continua funcionando.** Ele usa `rede.json` (modo sem banco) e as leituras gravadas (plano B da IA), e avisa na tela.
- **Sem framework e sem compilação.** Os arquivos vão para o servidor do jeito que foram escritos, e o site roda em qualquer hospedagem PHP comum.

**Fora do site** (ferramentas usadas só no computador, antes de publicar):

| Ferramenta | O que faz |
|---|---|
| `python/gerar.py` | Gera a rede fictícia: `site/dados/rede.json`, `banco/2-dados.sql` e os casos que conferem o cálculo em Python e em JavaScript |
| `python/comparar.py` | Compara os quatro métodos em 1.000 interrupções e grava `site/dados/resultados.json` |
| `python/medir_ia.py` | Mede quantos avisos a IA leu certo. Com `--ler`, pede leituras novas e grava `site/dados/leituras-gravadas.json` |
| `python/publicar.py` | Monta o ZIP do site para enviar à HostGator |
| `npm test` (Node.js) | Roda os testes automáticos, no computador e no GitHub |

---

## 6. Tecnologias, como rodar e como testar

### Tecnologias
- **HTML, CSS e JavaScript em módulos**, sem framework e sem etapa de compilação: os arquivos vão para o servidor do jeito que foram escritos.
- **PHP 8 com PDO** e **MariaDB/MySQL**, para login, planos, pedidos e avisos.
- **Leaflet** com as ruas do **OpenStreetMap**, para o mapa.
- **Python** (NumPy e SciPy), para gerar os dados fictícios e comparar os métodos. O cálculo existe em Python e em JavaScript, e os testes conferem que os dois dão o mesmo resultado.
- **Gemini API**, para ler os avisos.
- **Node.js**, só para rodar os testes automáticos (`npm test`). O site não usa Node: no ar, ele roda no navegador e no PHP.
- **Claude Code** (Anthropic), como ferramenta de apoio no desenvolvimento.
- Publicado na **HostGator** (hospedagem PHP comum).

<details>
<summary><b>Onde fica cada coisa</b></summary>

```text
site/            o site que vai ao ar
  *.html         telas: entrar, rede, pacientes, unidades, avisos, unidade, paciente
  js/            telas e cálculo (calculo.js e regras.js são o núcleo)
  api/           PHP: login, plano, sessão do paciente, pedidos, avisos e IA
  dados/         rede.json, avisos.json, resultados.json e leituras gravadas
  vendor/        Leaflet
banco/           tabelas e dados (importar na ordem 1 a 9)
python/          gerar dados, comparar métodos, medir a IA e montar o ZIP
tests/           testes automáticos (node --test)
telas/           modelos visuais usados como ponto de partida
```
</details>

### Rodar no computador, sem banco (o jeito mais rápido)

```bash
cd site
python -m http.server 8000
```

Abra `http://localhost:8000` e toque em **"Usar esta conta"**. Sem PHP, o RIDA entra no **modo sem banco**: lê `site/dados/rede.json`, monta e mostra planos, e avisa que "nada será salvo".

### Rodar completo (PHP 8 + MariaDB/MySQL)

1. Crie um banco e importe os arquivos de `banco/`, **na ordem**, de `1-tabelas.sql` a `9-avisos.sql`.
2. Copie `site/api/config.exemplo.php` para um arquivo `sira-config.php` **fora** da pasta pública (na HostGator, ao lado do `public_html`) e preencha a senha do banco e, se quiser, a chave do Gemini.
3. Gere o pacote com `python python/publicar.py` e extraia o `site-para-hostgator.zip` no `public_html`. O script dá uma versão nova a cada CSS e JavaScript, para o navegador não usar cópia antiga.

Para gerar os dados fictícios de novo: `python python/gerar.py`.

### Testar

```bash
npm test
```

São **93 testes automáticos**, rodados com Node.js (usamos a versão 22). No computador sem PHP, 84 passam e 9 são pulados, porque precisam de PHP. Esses arquivos de PHP (`php.test.js` e `leitura.test.js`) também foram rodados em um contêiner com PHP, e todos os testes deles passaram. Os testes rodam sozinhos no GitHub a cada envio.

| O que tem teste automático | Onde |
|---|---|
| Cálculo do plano, regras e o exemplo A e B | `calculo.test.js` (e casos gerados pelo Python, em `casos-python.json`) |
| Interrupção, trocas, transporte incluído e plano aprovado | `cenario.test.js` |
| Contagem das sessões afetadas por um aviso | `avisos.test.js` |
| O PHP monta a mesma interrupção que o JavaScript | `php.test.js` (precisa de PHP) |
| A conferência da leitura da IA, com uma IA falsa | `leitura.test.js` (precisa de PHP) |
| Conversa do paciente, página do paciente, Minha unidade, Unidades, relógio e semana | os outros arquivos de `tests/` |

**Testado à mão**, em um contêiner com PHP 8.4 e MariaDB 11: login, aprovação do plano, página do paciente, pedidos de ajuda e Minha unidade (`entrar.php`, `plano.php`, `sessao.php`, `pedidos.php` e `unidade.php`), também na tela de celular.

---

## 7. Dados fictícios, privacidade e segurança

**Dados**
- As 9 cidades da Baixada Santista são reais. **Clínicas, pacientes, vagas e avisos são inventados**, gerados por `python/gerar.py`.
- **Paciente é só um código.** Não existe campo de nome, CPF, endereço ou sintoma. O único texto livre é o motivo "Outro" de uma interrupção: tem até 120 letras e o aviso "Não escreva nome, CPF, endereço ou sintoma de paciente".
- `site/dados/rede.json` é público **de propósito**, porque tudo nele é inventado e serve para o modo sem banco. **Em um sistema real, esse arquivo não existiria.**
- A mensagem para o celular do paciente é uma simulação. **Nada é enviado.**

**Segurança**
- **Login verdadeiro**, conferido no servidor: senha guardada só como *hash* (`password_verify`), sessão nova a cada entrada (`session_regenerate_id`) e cookie `HttpOnly`, `Secure` e `SameSite=Lax`.
- **Cada arquivo da API confere o perfil.** Esconder um botão não basta: a conta de uma clínica não vê os dados da coordenação, nem chamando a API direto. A clínica vem da sessão, nunca do que o navegador envia.
- **Depois de 5 erros de senha seguidos, é preciso esperar 1 minuto.**
- **Consultas preparadas** no banco e textos colocados na tela com `textContent`, para que nenhum dado vire código.
- Ao salvar um plano, o servidor confere de novo se cada vaga existe, se não foi usada duas vezes e se a clínica não está parada.
- **A senha do banco e a chave da IA ficam só em `sira-config.php`, fora da pasta pública.** Nunca no repositório, no JavaScript ou no ZIP. Conferimos o histórico do Git, e não há senha nem chave em nenhum commit.
- As contas de demonstração são públicas de propósito. **Cada visitante tem uma simulação própria**, guardada por um cookie, e por isso uma pessoa não vê nem muda o plano de outra.
- O link do paciente tem um código sorteado. Se a coordenação aprova um plano novo, o link antigo avisa que foi substituído e não aceita mais resposta.

---

## Fontes

1. Ministério da Saúde, Biblioteca Virtual em Saúde. *Hemodiálise* (maio de 2019). <https://bvsms.saude.gov.br/hemodialise/>
2. Nerbass, F. B. et al. *Brazilian Dialysis Survey 2024*. Brazilian Journal of Nephrology, 2026. <https://www.scielo.br/j/jbn/a/ZrfymNGtMpMdxCb3mw5dT7D/?lang=en>
3. ABCDT. *Tragédia no RS: o drama dos renais crônicos* (8/5/2024). <https://abcdt.org.br/tragedia-no-rs-o-drama-dos-renais-cronicos/>
4. Jornal do Comércio. *Hospital de Pelotas recebe pacientes de outras cidades para hemodiálise* (6/5/2024). <https://www.jornaldocomercio.com/jornal-cidades/2024/05/1153023-hospital-de-pelotas-recebe-pacientes-de-outras-cidades-para-hemodialise.html>
5. Folha de S.Paulo. *Falta de água em clínicas deixa pacientes sem hemodiálise* (2015), republicado pelo SindSaúde-SP. <https://www.sindsaudesp.org.br/novo/noticia.php?id=4018>

---

<sub>Simulação com dados fictícios. Não substitui um profissional de saúde. Mapa © colaboradores do OpenStreetMap.</sub>
