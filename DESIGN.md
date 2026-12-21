# Guia de design: sistema de trabalho

O site deve parecer um sistema que a coordenação usa todo dia: calmo, direto e fácil de ler. Os modelos estão em `telas/`.

## Como usar os modelos

As telas são uma referência. Não copie igual: melhore.

**Mantenha:**
- a divisão em sistema com login e página do paciente (não há site público);
- o que cada tela mostra e faz, como está em `ESPECIFICACAO.md`;
- as cores com o mesmo significado, a letra e a aparência calma de sistema;
- o mapa real, os avisos de dados fictícios e o 192.

**Pode mudar:**
- posição, tamanho e espaço dos blocos;
- forma de tabelas, botões, menus, etiquetas e barras;
- detalhes que deixem a tela mais clara ou com identidade própria.

Antes de programar cada tela, diga em até três linhas o que vai fazer diferente do modelo e por quê. Espere o ok. Não traga de volta animação de enfeite, blocos grandes de cor nem textos longos.

## Cores

| Nome | Código | Uso |
|---|---|---|
| Texto | `#14233A` | Texto principal |
| Marinho | `#12294A` | Menu lateral |
| Azul | `#0B57A4` | Botão principal, seleção, sessão feita, plano do sistema |
| Âmbar | `#D99A00` | Nova vaga |
| Âmbar claro | `#FFF3D1` | Informação que pede atenção |
| Vermelho | `#B42318` | Parada, falta, atraso |
| Vermelho claro | `#FCEBE9` | Fundo de etiqueta de atraso |
| Azul claro | `#E8F1FA` | Item selecionado, etiqueta de prioridade |
| Linha | `#D9E1EA` | Bordas e divisões |
| Fundo | `#F5F7FA` | Fundo da página |
| Apoio | `#526277` | Texto secundário |

A maior parte da tela é branca ou cinza bem claro. Cor forte só com função: ação, seleção, alerta ou estado. Nunca usar cor como único sinal: sempre há símbolo ou palavra. Não usar o logo do SUS nem parecer site oficial.

## Letra

IBM Plex Sans, pesos 400, 500 e 600. Título da página 26 px, título de bloco 18 px, texto 16 px, apoio 14 px. Nada menor que 14 px, fora o mapa.

## Estrutura
- Sistema: menu fixo à esquerda. Coordenação vê Rede, Pacientes, Unidades e Avisos. A clínica vê só Minha unidade. Embaixo, o nome da conta e Sair.
- No alto de cada tela: título, uma linha de apoio e as ações à direita.
- Conteúdo em tabelas e blocos brancos, com borda de 1 px e cantos de 8 px. Sem sombra e sem degradê.
- Exceção, decisão de 20/12/2026: a tela Entrar segue o desenho "Login SIRA (nova versão)", feito no Canva. Painel azul com degradê à esquerda, cartão branco com sombra leve e efeito ao passar o mouse nas contas e no botão Entrar. No celular, o painel vira uma faixa no alto.
- Botões com 44 px de altura e cantos de 6 px. Um botão azul principal por área; os outros são brancos com borda.
- Decisão de 20/12/2026 (rodada de layout, a partir de um modelo da usuária): blocos com cantos de 14 px, botões e campos com 8 px, botões brancos com texto azul e borda azul-clara. Menu com a palavra "Menu", ícone em cada tela e uma barra azul-clara no item aberto. Acima do título, uma etiqueta curta em maiúsculas azuis (ex.: "Rede · Baixada Santista"). Números principais em cartões azul-claros (`.cartoes` no `base.css`), vermelho claro quando o número é ruim, como atrasados ou sem vaga. Opções como as clínicas da Rede: botão com ponto cinza e o nome de apoio entre parênteses. Abas que filtram uma lista podem ser botões fora do bloco (`.abas.pilulas`), com a quantidade em cinza ao lado. Números de resumo em linha (`.indicadores`), sem cartão. Na tela Unidades, a linha inteira da clínica abre a agenda num painel lateral (`<dialog>` à direita; no celular, tela cheia), com seta › no fim da linha; o nome da cidade continua sendo o link para o teclado. Decisão de 21/12/2026: o nome na tela passa a ser RIDA — Rede Integrada de Diálise e Apoio; o que é interno (banco, sira-config.php, cookies e chaves do navegador) continua com sira. Decisão de 21/12/2026: na tela, "parada" virou "interrupção" ("Clínicas com interrupção no período", "Santos com interrupção de 21/12 a 23/12", "Informar interrupção", "Histórico de interrupções"); os nomes internos do código (paradas, montarParada) não mudaram, e "máquina parada" continua, porque fala da máquina. O símbolo do RIDA é o mesmo em todas as telas, inclusive Entrar e a página do paciente: três pontos ligados (●●○) e "RIDA" em negrito com letras espaçadas. Página do paciente (decisão de 21/12/2026, a partir de um modelo da usuária): mensagem com cara de notificação de celular; "PRÓXIMA SESSÃO" com a clínica e o transporte em linhas com ícone; caixa do 192 com o botão "Ligar para o 192" sempre visível; Dúvidas com cara de aplicativo de mensagens e as perguntas em botões arredondados.

## Sessões da semana

| Estado | Desenho |
|---|---|
| Feita | Azul com sinal de certo |
| Faltou | Branca com contorno vermelho e X |
| Nova vaga | Âmbar |
| Sem vaga | Vermelha com X branco |
| Marcada | Branca com contorno cinza |

Criar uma função só, `semana(sessoes)`, usada em todas as telas.

Decisão de 20/12/2026: cada sessão é um quadrado de cantos arredondados (antes era bolinha ligada por uma linha), com o dia e o estado escritos embaixo. A palavra do estado tem a cor do estado (âmbar escuro `#8A5A00` para nova vaga, porque o âmbar claro some no branco).

## Mapa
- Mapa real da Baixada Santista, com Leaflet e ruas do OpenStreetMap. Já está pronto em `site/js/mapa.js` e `site/css/mapa.css`.
- As cores das ruas são suavizadas no CSS, para os números aparecerem primeiro.
- Linhas azuis, mais grossas quando levam mais gente. Elas mostram o destino, não a rota.
- O crédito "© OpenStreetMap" no canto é obrigatório.

## Texto
- Títulos curtos e fixos. O que aconteceu vai em uma etiqueta, como "Santos parada".
- Falar como as pessoas falam: "Precisa de vaga até sexta, 6h".

## Movimento
- Nenhuma animação de enfeite. Só mudança de cor ao passar o mouse e o contorno de foco no teclado.

## Celular
- O menu vira uma faixa no alto, que rola para o lado.
- Na tela Pacientes, cada linha da tabela vira um bloco: código e situação em cima, nova vaga e transporte embaixo.
- Na tela Rede, o mapa mostra só os números, e a lista de cidades com a quantidade de pacientes fica embaixo.
