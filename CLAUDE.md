# Regras para o Claude Code

Leia `ESPECIFICACAO.md` e `DESIGN.md` antes de tudo. A usuária conhece Python e está aprendendo o resto. Responda em português.

## Como trabalhar
- Faça uma etapa por vez, na ordem de `PEDIDOS.md`. Antes, mostre em poucas linhas quais arquivos vai criar ou mudar e peça um ok. Um ok vale para a etapa inteira.
- Explique o porquê das decisões e todo termo técnico novo em uma ou duas frases.
- No fim da etapa: rode `npm test`, diga o que testar no navegador e pare.
- Escolha sempre a solução mais simples. Não acrescente função que não esteja na especificação.

## O que já está pronto e testado
- `site/js/calculo.js` e `site/js/regras.js`: o cálculo. Não reescreva. Se achar um erro, mostre primeiro um teste que falha.
- `site/js/mapa.js`: o mapa real. Uso: `criarMapa(elemento, clinicas, aoTocar)` e depois `mostrar({ paradas, recebem })`.
- `python/`: gera os dados e os resultados. Se mudar uma regra, mude nos dois lugares, rode `python python/gerar.py` e `python python/comparar.py` e depois `npm test`.
- `banco/`: tabelas e dados. Testados em MariaDB.
- `telas/`: modelos visuais. São ponto de partida, não desenho final. Veja "Como usar os modelos" em `DESIGN.md`.

## Regras técnicas
- Só HTML, CSS, JavaScript em módulos e PHP 8 com PDO. Sem framework e sem compilação. A única biblioteca é o Leaflet, já guardada em `site/vendor/`. De fora vêm só a fonte e as ruas do mapa.
- Use caminhos relativos, porque o site pode ficar em uma subpasta.
- Coloque texto na tela com `textContent`, nunca com `innerHTML` para dados.
- No PHP, use consultas preparadas e confira toda entrada.
- Senha do banco e chave da IA ficam em um arquivo fora de `public_html`. Nunca no repositório, no JavaScript ou na conversa.

## Regras do projeto
- O login precisa ser verdadeiro: confira sessão e perfil no servidor, em cada arquivo da API.
- Todos os dados são fictícios. Paciente é só código. Nunca crie campo de nome, CPF, endereço ou sintoma.
- Nunca invente estatística, fonte ou resultado. Os números vêm do cálculo ou de `site/dados/resultados.json`.
- O sistema sugere e a equipe de saúde decide.
