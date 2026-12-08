# FINOVA — educação financeira

Plataforma educativa feita com HTML, CSS e JavaScript, sem dependências externas de execução. A interface reúne **Minha jornada** e **Planilha financeira**, com versões para celular e computador, modos claro e escuro e mascote próprio.

## Executar localmente

Com Node.js instalado, execute na raiz deste repositório:

```sh
node scripts/serve.mjs
```

Abra http://127.0.0.1:4173. Também é possível servir a pasta `dist/` com Live Server. A entrada da aplicação é `dist/index.html`, que carrega `platform.js`.

## Funcionalidades

- Jornada com oito seções, 16 unidades e 96 etapas. Práticas, revisões e desafios têm cinco questões; simulações têm três.
- Retorno de acerto ou incentivo junto da pergunta, com avanço direto para a próxima questão. A conclusão e as recompensas são salvas automaticamente na última resposta correta.
- XP, níveis, moedas virtuais, estrelas e progresso individual neste navegador. Repetir atividades não duplica recompensas.
- Planilha com entradas, gastos, resumo por mês, filtros por categoria, metas, conquistas e importação/exportação CSV.
- Cores por função, navegação inferior e preferência por movimento reduzido.

## Dados e armazenamento

Esta versão é estática: não há servidor de autenticação, banco de dados nem sincronização entre dispositivos. O nome do perfil identifica um perfil local.

O progresso educativo usa a chave `finova-platform-v2` no `localStorage`. O perfil permite exportar e importar esse progresso em JSON. As movimentações usam `trilha-financeira-ledger-v1` e podem ser exportadas em CSV. Metas e hábitos financeiros usam `finova-finance-habits-v1`; o planejamento adicional usa `finova-budget-v1`.

Os exemplos financeiros são fictícios e as moedas virtuais não têm valor monetário. Detalhes da jornada estão em [TRILHA.md](TRILHA.md). Módulos e simuladores anteriores permanecem no código para compatibilidade com os dados existentes.

## Verificar

```sh
node scripts/build-client.mjs
node --test tests/*.test.mjs
node scripts/verify-finance.mjs
```

O build verifica sintaxe e arquivos referenciados, sem gerar bundle. Com o servidor local ativo, os testes opcionais de interface usam Microsoft Edge headless no Windows:

```sh
node scripts/verify-trail.mjs
node scripts/verify-finance-friendly.mjs
```

Os relatórios e capturas ficam em `test-results/`, fora do versionamento. Os scripts de interfaces anteriores foram preservados e não representam o fluxo atual.
