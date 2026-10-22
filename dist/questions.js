// Questões originais. As leituras de apoio são materiais públicos do Banco Central e da CVM.
export const levels = [
  {
    id: 1,
    title: 'Primeiros passos',
    subtitle: 'Conheça o seu dinheiro',
    description: 'Entenda o que entra, o que sai e o que merece prioridade no seu dia a dia.',
    icon: 'bolt',
    color: '#2F9D78',
    reading: {
      label: 'Banco Central · O que é um orçamento pessoal?',
      url: 'https://www.bcb.gov.br/meubc/faqs/p/o-que-e-um-orcamento-pessoal'
    },
    questions: [
      {
        id: 'q1',
        prompt: 'Qual destas movimentações é uma receita no orçamento de uma pessoa?',
        options: ['Pagar a conta de energia', 'Receber o salário', 'Comprar alimentos', 'Pagar uma passagem de ônibus'],
        answer: 1,
        explanation: 'Receita é o dinheiro que entra no orçamento, como o salário. Pagamentos por produtos e serviços são despesas.'
      },
      {
        id: 'q2',
        prompt: 'Lia recebeu R$ 1.800 e gastou R$ 1.550 no mês. Qual foi o saldo desse mês?',
        options: ['R$ 250 positivos', 'R$ 250 negativos', 'R$ 1.550 positivos', 'R$ 3.350 positivos'],
        answer: 0,
        explanation: 'O saldo é a diferença entre receitas e despesas: R$ 1.800 − R$ 1.550 = R$ 250. Nesse mês, entrou mais dinheiro do que saiu.'
      },
      {
        id: 'q3',
        prompt: 'O orçamento está apertado. Qual compra atende a uma necessidade essencial nesta situação?',
        options: ['Um ingresso para o cinema', 'Uma nova capa para um celular que já está protegido', 'Um medicamento prescrito para um tratamento necessário', 'Um jogo que acabou de ser lançado'],
        answer: 2,
        explanation: 'O medicamento necessário ao tratamento atende a uma necessidade de saúde. Distinguir necessidades de desejos ajuda a definir prioridades.'
      },
      {
        id: 'q4',
        prompt: 'Para que serve registrar receitas e despesas em um orçamento?',
        options: ['Garantir que a renda aumente automaticamente', 'Dispensar a conferência das contas', 'Eliminar qualquer imprevisto', 'Entender os gastos e planejar o uso do dinheiro'],
        answer: 3,
        explanation: 'O orçamento mostra de onde vem e para onde vai o dinheiro. Com esse registro, fica mais fácil planejar escolhas e identificar ajustes.'
      },
      {
        id: 'q5',
        prompt: 'Qual exemplo é uma despesa mensal de valor fixo, nas condições descritas?',
        options: ['Um presente comprado apenas neste mês', 'O aluguel de R$ 800, previsto no contrato e sem reajuste neste período', 'Um conserto inesperado da geladeira', 'Uma viagem feita uma vez por ano'],
        answer: 1,
        explanation: 'Nesse período, o aluguel tem valor definido e se repete a cada mês. Ele deve aparecer no planejamento mensal.'
      }
    ]
  },
  {
    id: 2,
    title: 'Dinheiro em equilíbrio',
    subtitle: 'Pequenas escolhas, grandes planos',
    description: 'Organize gastos, transforme desejos em metas e se prepare para as contas futuras.',
    icon: 'wallet',
    color: '#5271D9',
    reading: {
      label: 'Banco Central · Caderno de Educação Financeira',
      url: 'https://www.bcb.gov.br/pre/pef/port/caderno_cidadania_financeira.pdf'
    },
    questions: [
      {
        id: 'q6',
        prompt: 'Davi cancela duas assinaturas que não usa, de R$ 25 e R$ 35 por mês. Sem multas, quanto economiza em 3 meses?',
        options: ['R$ 60', 'R$ 120', 'R$ 180', 'R$ 300'],
        answer: 2,
        explanation: 'As assinaturas somam R$ 60 por mês. Em 3 meses, a economia é R$ 60 × 3 = R$ 180.'
      },
      {
        id: 'q7',
        prompt: 'Bia quer juntar R$ 600 em 6 meses, começando do zero. Sem considerar rendimentos, quanto precisa guardar por mês?',
        options: ['R$ 100', 'R$ 60', 'R$ 120', 'R$ 600'],
        answer: 0,
        explanation: 'Divida o valor da meta pelo prazo: R$ 600 ÷ 6 = R$ 100 por mês. Definir valor e prazo torna a meta mais concreta.'
      },
      {
        id: 'q8',
        prompt: 'O limite planejado para compras de mercado é R$ 350 neste mês. Já foram gastos R$ 290. Quanto resta dentro desse limite?',
        options: ['R$ 40', 'R$ 90', 'R$ 640', 'R$ 60'],
        answer: 3,
        explanation: 'R$ 350 − R$ 290 = R$ 60. Conferir o que já foi gasto ajuda a acompanhar o planejamento.'
      },
      {
        id: 'q9',
        prompt: 'Uma taxa anual de R$ 240 vence daqui a 12 meses. Partindo do zero e sem rendimentos, quanto separar por mês para pagá-la?',
        options: ['R$ 12', 'R$ 20', 'R$ 24', 'R$ 120'],
        answer: 1,
        explanation: 'R$ 240 ÷ 12 = R$ 20 por mês. Uma conta previsível pode ser planejada mesmo que não seja mensal.'
      },
      {
        id: 'q10',
        prompt: 'O planejamento mostra R$ 2.000 de receitas e R$ 2.150 de despesas. Qual mudança equilibra esse orçamento sem criar dívida?',
        options: ['Manter os gastos e ignorar a diferença', 'Usar R$ 150 do limite do cartão como renda', 'Reduzir R$ 150 de gastos opcionais previstos', 'Adicionar uma compra parcelada de R$ 150'],
        answer: 2,
        explanation: 'Faltam R$ 150 para que as despesas caibam na receita. Reduzir esse valor nos gastos opcionais leva as despesas a R$ 2.000.'
      }
    ]
  },
  {
    id: 3,
    title: 'Fora do vermelho',
    subtitle: 'Crédito com consciência',
    description: 'Descubra como juros e parcelas afetam o orçamento e como comparar custos.',
    icon: 'shield',
    color: '#DB9250',
    reading: {
      label: 'Banco Central · Cuidados ao contratar crédito',
      url: 'https://www.bcb.gov.br/meubc/faqs/p/cuidados-na-hora-de-contratar-uma-operacao-de-credito'
    },
    questions: [
      {
        id: 'q11',
        prompt: 'Em um exemplo didático, um empréstimo de R$ 1.000 cobra juros simples de 2% ao mês por 3 meses, sem outros custos. Qual é o total de juros?',
        options: ['R$ 60', 'R$ 20', 'R$ 106', 'R$ 1.060'],
        answer: 0,
        explanation: 'Nos juros simples, a taxa incide sempre sobre o valor inicial: R$ 1.000 × 0,02 × 3 = R$ 60. Somando o principal, o pagamento total seria R$ 1.060.'
      },
      {
        id: 'q12',
        prompt: 'Um produto custa R$ 500 à vista ou 6 parcelas de R$ 90, sem cobranças extras. Quanto a mais se paga no parcelamento?',
        options: ['R$ 90', 'R$ 30', 'R$ 40', 'R$ 540'],
        answer: 2,
        explanation: 'As parcelas somam 6 × R$ 90 = R$ 540. A diferença para o preço à vista é R$ 540 − R$ 500 = R$ 40.'
      },
      {
        id: 'q13',
        prompt: 'Ao comparar empréstimos de mesmo valor e prazo, por que consultar o Custo Efetivo Total (CET)?',
        options: ['Porque mostra apenas o valor da primeira parcela', 'Porque considera juros e outros custos, como tarifas e tributos', 'Porque garante que qualquer empréstimo cabe no orçamento', 'Porque elimina a necessidade de ler o contrato'],
        answer: 1,
        explanation: 'O CET reúne os custos da operação em uma taxa, facilitando a comparação de propostas. A capacidade de pagar as parcelas também precisa ser avaliada.'
      },
      {
        id: 'q14',
        prompt: 'Uma pessoa quer negociar dívidas atrasadas. Qual é um bom primeiro passo para preparar uma proposta viável?',
        options: ['Aceitar qualquer parcela para encerrar a conversa', 'Contratar outro empréstimo sem comparar os custos', 'Parar de acompanhar as contas', 'Listar dívidas, custos e quanto cabe no orçamento'],
        answer: 3,
        explanation: 'Conhecer as dívidas e o orçamento ajuda a avaliar propostas de negociação. Um acordo precisa ter pagamentos que a pessoa consiga cumprir.'
      },
      {
        id: 'q15',
        prompt: 'O limite disponível de um cartão de crédito deve ser tratado como o quê?',
        options: ['Uma possibilidade de compra que gera obrigação de pagamento', 'Uma renda extra que não precisa ser devolvida', 'Um desconto automático em todas as compras', 'Uma reserva de dinheiro já pertencente à pessoa'],
        answer: 0,
        explanation: 'Usar crédito antecipa uma compra e cria um compromisso de pagamento. O limite do cartão não aumenta a renda da pessoa.'
      }
    ]
  },
  {
    id: 4,
    title: 'Futuro em construção',
    subtitle: 'Mais preparo, mais tranquilidade',
    description: 'Aprenda sobre reserva de emergência, acesso ao dinheiro e cuidado com riscos.',
    icon: 'flag',
    color: '#9470CE',
    reading: {
      label: 'CVM · Reserva para emergências',
      url: 'https://www.gov.br/investidor/pt-br/investir/antes-de-investir/defina-seus-objetivos/emergencias-e-aposentadoria'
    },
    questions: [
      {
        id: 'q16',
        prompt: 'Qual situação combina com a finalidade de uma reserva de emergência?',
        options: ['Aproveitar uma promoção de roupas sem necessidade', 'Pagar uma viagem de férias já planejada', 'Cobrir uma despesa urgente e inesperada de saúde', 'Comprar um celular novo a cada lançamento'],
        answer: 2,
        explanation: 'A reserva ajuda a enfrentar imprevistos, como despesas urgentes de saúde ou perda de renda. Gastos planejados podem ter metas separadas.'
      },
      {
        id: 'q17',
        prompt: 'Por que a liquidez é importante para uma reserva de emergência?',
        options: ['Porque garante o maior rendimento do mercado', 'Porque permite acessar o dinheiro quando surge uma necessidade', 'Porque elimina todos os riscos de um investimento', 'Porque impede qualquer retirada do dinheiro'],
        answer: 1,
        explanation: 'Liquidez está ligada à facilidade de converter um recurso em dinheiro disponível. É importante conferir prazos e condições de resgate.'
      },
      {
        id: 'q18',
        prompt: 'Qual afirmação explica corretamente a diversificação de investimentos?',
        options: ['Garante lucro em todos os meses', 'Elimina completamente a possibilidade de perdas', 'Consiste em colocar todo o dinheiro em um único ativo', 'Distribui recursos entre exposições diferentes e pode reduzir riscos'],
        answer: 3,
        explanation: 'Diversificar pode reduzir a concentração de riscos ao distribuir recursos entre exposições diferentes. Isso não elimina os riscos nem garante retorno.'
      },
      {
        id: 'q19',
        prompt: 'Um anúncio promete dobrar seu dinheiro rapidamente, sem risco, e pressiona por uma transferência imediata. Qual atitude é mais prudente?',
        options: ['Interromper a decisão e verificar a oferta em canais oficiais', 'Transferir logo para não perder a oportunidade', 'Pedir mais limite no cartão para participar', 'Confiar apenas nos depoimentos do anúncio'],
        answer: 0,
        explanation: 'Promessas de ganhos elevados sem risco e pressão para decidir são sinais de alerta. Verificar a oferta e quem a apresenta ajuda a evitar fraudes.'
      },
      {
        id: 'q20',
        prompt: 'Em um exercício, Rafa define uma reserva de R$ 4.800. Já tem R$ 1.800 e guardará R$ 300 por mês. Sem rendimentos ou retiradas, quantos meses faltam?',
        options: ['6 meses', '16 meses', '10 meses', '12 meses'],
        answer: 2,
        explanation: 'Faltam R$ 4.800 − R$ 1.800 = R$ 3.000. Guardando R$ 300 por mês, Rafa alcança a meta em 10 meses.'
      }
    ]
  }
];
