# Jornada Finova

A rota `#modulos` contém oito seções, duas unidades por seção e seis etapas por unidade: conceito, escolha, simulação numérica, revisão, desafio e baú. A rota `#aulas` preserva os módulos anteriores. A planilha financeira permanece disponível em `#financeiro`.

As etapas de escolha, revisão e desafio têm cinco questões cada; as simulações têm três. O retorno aparece junto da pergunta: o acerto destaca a alternativa e permite seguir; o erro oferece explicação e nova tentativa. A última resposta certa registra a conclusão e as recompensas automaticamente no mesmo retorno, sem uma segunda tela de celebração. O próximo clique abre a atividade seguinte.

As questões adicionais foram anexadas às anteriores para manter os índices do progresso parcial existente. Etapas já concluídas continuam concluídas. O rascunho aceita o total de questões de cada etapa, incluindo a retomada após a quarta resposta.

O progresso usa `state.trail.results` e `state.trail.drafts` no estado existente `finova-platform-v2`. O backup do perfil inclui esses campos; versões anteriores são aceitas sem preencher a nova trilha. A nova jornada não concede créditos retroativos por conteúdos diferentes dos módulos anteriores.

Cada resposta registra a etapa e a quantidade de erros. A fase deve ser concluída antes de desbloquear a seguinte. Conteúdos bloqueados podem ser consultados livremente. Baús são opcionais para avançar. Revisões podem melhorar estrelas (três sem erros, duas com um erro, uma com dois ou mais), sem duplicar XP ou moedas. Todos os exercícios permitem novas tentativas.

XP, moedas, nível e ofensiva usam o sistema existente. Concluir um desafio concede uma medalha. Missões de uma etapa por dia e cinco por semana recebem recompensas automaticamente. A semana começa na segunda-feira, usando a data local do dispositivo. Valores e taxas das simulações são fictícios.

## Persistência e integração pendente

Esta cópia é uma aplicação estática servida pelo Node, sem autenticação, banco ou API. O perfil é um nome local, não uma conta autenticada. A persistência atual é no navegador, com exportação/importação e atualização entre abas. **Sincronização entre dispositivos depende de integrar o backend autenticado do projeto**, cuja localização foi solicitada ao responsável. Não há endpoint fictício nem indicação de que os dados foram sincronizados.

Quando o backend estiver disponível, ele deve identificar o aluno pela sessão, validar a sequência e as respostas no servidor e gravar recompensas com chave única por usuário/atividade, em transação. O cliente atual não é uma fronteira de segurança para pontuação competitiva. O conteúdo e as operações da trilha estão separados em `dist/trail-content.js` e `dist/trail-engine.js` para permitir essa integração.

## Verificação

Execute na pasta principal:

```text
node iniciar-finova.mjs --build
node --test trilha-financeira/tests/*.test.mjs
```

A verificação de interface usa o Edge headless instalado no Windows, sem pacotes adicionais. Com o servidor ativo (`npm start`), execute `node trilha-financeira/scripts/verify-trail.mjs`. Ela testa progresso, erros, simulação, retomada, consulta de fases futuras, tema e larguras de 320, 390, 768 e 1440 pixels.
