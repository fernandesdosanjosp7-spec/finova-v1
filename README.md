# Finova · Educação financeira

Plataforma em português com uma jornada de aprendizado e uma aba de controle financeiro. O banco tem **20 questões originais em quatro níveis de cinco**. Cada questão acertada pela primeira vez vale **10 XP**; cinco acertos únicos concluem o nível e liberam o próximo. É possível retomar uma etapa e revisar níveis concluídos, sem duplicar XP.

O controle financeiro adapta a estrutura da **Planilha de Organização Financeira do Primo Pobre — Versão 2026**, com receitas, despesas essenciais e não essenciais. Permite cadastrar, editar e excluir lançamentos, acompanhar o saldo por mês e importar ou exportar CSV.

Em **Meu dinheiro**, o planejador divide renda, despesas e dinheiro a guardar, com percentual ajustável. Calcula a meta e o prazo estimado da reserva de emergência, sem contar os aportes duas vezes. O botão “Usar números deste mês” carrega receitas e despesas essenciais dos lançamentos; a categoria Investimentos fica fora da base da reserva. Os valores podem ser revisados manualmente.

Em **Investir**, há três etapas curtas com exercícios e progresso próprio, oito possibilidades de investimento, comparação de duas opções e um simulador de aportes. A simulação usa taxa anual efetiva convertida para mensal e aportes no fim do mês; aceita cenários negativos e não desconta impostos, taxas ou inflação. As taxas são hipóteses educativas. As fontes oficiais estão acessíveis na interface.

Para executar, abra um terminal nesta pasta e rode:

```sh
node scripts/build-client.mjs
node scripts/serve.mjs
```

Acesse **http://127.0.0.1:4173**. O projeto usa HTML, CSS e JavaScript, sem instalação de dependências. O comando de build atualiza a tela inicial no HTML e gera um único arquivo de JavaScript para o navegador. Execute-o após alterar os arquivos da interface.

O progresso e os lançamentos ficam no `localStorage`, vinculados ao navegador e ao endereço da plataforma. Os dados não são sincronizados com um servidor nem entre dispositivos. Use **Exportar CSV** para guardar uma cópia dos lançamentos do mês selecionado; **Importar CSV** permite restaurá-los. O CSV financeiro não inclui o progresso das questões.

Para verificar a lógica de aprendizado e o controle financeiro:

```sh
node --test tests/progress.test.mjs
node --test tests/planning.test.mjs
node scripts/verify-finance.mjs
```

A verificação opcional de interface usa o Microsoft Edge instalado no Windows. Com o servidor em execução, rode:

```sh
node scripts/browser-check.mjs
```

Os materiais de apoio incluem o [Caderno de Educação Financeira do Banco Central](https://www.bcb.gov.br/pre/pef/port/caderno_cidadania_financeira.pdf), os [cuidados ao contratar crédito](https://www.bcb.gov.br/meubc/faqs/p/cuidados-na-hora-de-contratar-uma-operacao-de-credito) e as orientações da CVM sobre [reserva de emergência](https://www.gov.br/investidor/pt-br/investir/antes-de-investir/defina-seus-objetivos/emergencias-e-aposentadoria) e [riscos ao investir](https://www.gov.br/investidor/pt-br/investir/cuidados-ao-investir/evitando-problemas).
