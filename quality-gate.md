# Quality gates

## Objetivo
Implementar uma série de verificações e gates para desenvolvimento agêntico.

## Utilização
A ideia é utilizar em workflows automatizados em PRs para possibilitar o fluxo de codificação agêntica automatizada, criando workflows de agentes em que ao abrir uma PR serão instruídos a fazer babysitting da PR até que fique verde para o merge.

## Fluxo inspirado
1. `npm ci` - instalação determinística
2. `npm audit --audit-level=critical` - BLOQUEIA se tiver crítica
3. `npm audit --audit-level=high` - AVISA se tiver crítica
4. `npm run lint` - lint do projeto
5. `npm run test:coverage:ci` - tester (jest/vitest, etc) + coverage
6. `node scripts/quality-gate.js` - A parte mais crítica do que eu quero fazer
7. Sticky comment + step summary
8. Upload artifacts (coverage, reports, etc.)

O passo 8 serve para que os agentes possam se basear a cada loop após a abertura da PR para entender os resultados dos testes e o que levou aos resultados.

O passo 6 é o principal, o coração de tudo isso, pois ele contém as baselines e para onde o PR está levando as métricas.

## Quality gates
A ideia é coletar métricas do código, como métricas do eslint, coverage, duplicação de código com o `jscpd`, complexidade ciclomática e qualidade de código no geral.

### Baselines
Baselines são geradas a partir da análise do código em determinado momento, servem para indicar o estado do código e como base para não piorar a partir daquilo.

