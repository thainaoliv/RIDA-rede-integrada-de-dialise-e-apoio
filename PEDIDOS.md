# Pedidos para o Claude Code

Um por vez. Teste, salve no GitHub e publique antes do próximo.

As telas da pasta `telas/` são modelo, não cópia. Se algo ficar igual demais ou estranho, peça: "Me mostre outra opção para esta parte, seguindo o DESIGN.md."

## Etapa 0: colocar no ar
> Leia CLAUDE.md, ESPECIFICACAO.md e DESIGN.md. Faça só a etapa 0: uma página simples em site/index.html, com o nome do projeto e as cores do guia, para eu publicar na HostGator. Me mostre também como enviar o projeto para o GitHub. Espere meu ok.

**Pronta quando:** o link abre no celular, pelo 4G, com cadeado.

## Etapa 1: base e exemplo
> Etapa 1: crie o CSS base, o menu do site público e a função semana(). Depois faça a página Exemplo (seção 4.1), usando calculo.js e desafio.json. Use as telas como modelo, sem copiar igual: me diga antes o que vai mudar. Espere meu ok.

O menu lateral do sistema foi para a etapa 2, junto com a primeira tela do sistema.

**Pronta quando:** alguém de fora entende, sem ajuda, para onde vai cada paciente e por que 1 atrasa.

## Etapa 2: rede e pacientes
> Etapa 2: crie o menu lateral do sistema e faça as telas Rede e Pacientes (4.2 e 4.3), ainda sem banco, lendo site/dados/rede.json e usando o mapa pronto de site/js/mapa.js. Deixe login, aprovar e pedidos de ajuda para as etapas 4 e 5. Espere meu ok.

**Pronta quando:** Santos parada por 3 dias mostra 59 pacientes, 51 no prazo e 8 atrasados.

## Etapa 3: análise
> Etapa 3: faça a página Análise (4.5), no site público, lendo resultados.json. Espere meu ok.

**Pronta quando:** os números batem com a seção 7.

## Etapa 4: banco e login
> Etapa 4: crie a conexão com o banco e o login (4.7, 4.9 e seção 5), com as contas de demonstração. Só entrar, sair e proteger as telas do sistema. Me explique cada arquivo PHP. Antes, me diga como criar o banco na HostGator e onde guardar a senha dele. Espere meu ok.

**Pronta quando:** sem login, as telas do sistema não abrem; a conta cedro não consegue ver os dados da coordenação, nem chamando a API direto.

## Etapa 5: plano, unidade e paciente
> Etapa 5: ligue ao banco, nesta ordem: aprovar plano, página do paciente, chatbot, pedidos de ajuda e Minha unidade (4.2, 4.3, 4.6 e 4.8). Pare depois de cada um para eu testar. Espere meu ok.

**Pronta quando:** eu aprovo um plano como coordenação, entro como cedro e vejo os 10 pacientes que vão chegar; e um pedido feito no chatbot aparece em Pedidos de ajuda, na conta da coordenação.

## Etapa 6: avisos com IA
> Etapa 6: faça a tela Avisos (4.4) e a leitura com IA (seção 6), com plano B e medição. Me diga onde guardar a chave. Espere meu ok.

**Pronta quando:** a medição roda, e a tela funciona com a IA desligada.

## Etapa 7: fechar
> Etapa 7: escreva o README (seção 8), revise o site no celular e no teclado e confira se não há senha ou chave em nenhum commit. Liste o que encontrou antes de corrigir.

**Pronta quando:** duas pessoas de fora entendem o projeto sem explicação.

## Se o tempo apertar
As etapas 0, 1, 2, 3 e 7 já formam um projeto completo. Corte primeiro a etapa 6, depois a 5.
