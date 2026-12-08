// Catálogo autoral. Valores, taxas e oportunidades são hipóteses do jogo.
export const AVATARS = [
  {id:'sol',name:'Sol',color:'#f4c8ab',hair:'#263c53',shirt:'#358eb8',style:'curly'},
  {id:'leo',name:'Léo',color:'#b97f5d',hair:'#273648',shirt:'#269c81',style:'short'},
  {id:'maya',name:'Maya',color:'#dca87d',hair:'#503b39',shirt:'#776bc5',style:'long'},
  {id:'kai',name:'Kai',color:'#e9c2a0',hair:'#503e30',shirt:'#d58b45',style:'wavy'}
];

export const TRAJECTORIES = [
  {id:'apprentice',name:'Primeiro emprego',description:'Aprendiz com moradia compartilhada e uma renda menor. O custo de vida também é menor.',income:160000,initialCash:30000,rent:40000,utilities:10000,transport:10000,job:'assistant',skills:[],benefit:'Horário compatível com os estudos',icon:'seed'},
  {id:'worker',name:'Uma nova fase',description:'Atendente que mora por conta própria. Mais renda, mais responsabilidades recorrentes.',income:240000,initialCash:50000,rent:75000,utilities:18000,transport:18000,job:'attendant',skills:['service'],benefit:'Jornada regular e aprendizado em atendimento',icon:'wallet'},
  {id:'freelancer',name:'Talento em construção',description:'Profissional de criação com uma habilidade inicial e custos maiores. A renda segue contratos fictícios recorrentes neste MVP.',income:300000,initialCash:70000,rent:95000,utilities:24000,transport:26000,job:'creative',skills:['digital'],benefit:'Flexibilidade de horário; sem benefícios extras em dinheiro',icon:'chart'}
];

export const GOALS = [
  {id:'motorcycle',name:'Minha primeira moto',description:'Comprar uma moto fictícia sem comprometer as contas.',target:600000,asset:true,icon:'route'},
  {id:'home',name:'Entrada da casa própria',description:'Formar a entrada de uma casa no cenário do jogo.',target:2000000,asset:true,icon:'home'},
  {id:'college',name:'Pagar minha faculdade',description:'Juntar o valor de uma etapa de formação fictícia.',target:1000000,asset:false,icon:'book'},
  {id:'business',name:'Meu próprio negócio',description:'Formar o capital inicial de um pequeno negócio fictício.',target:800000,asset:true,icon:'wallet'},
  {id:'reserve',name:'Uma reserva para respirar',description:'Construir uma base inicial para lidar com imprevistos.',target:200000,asset:false,icon:'shield'},
  {id:'stability',name:'Estabilidade financeira',description:'Formar uma margem financeira e acompanhar os compromissos.',target:400000,asset:false,icon:'seed'}
];

export const JOBS = [
  {id:'assistant',name:'Aprendiz administrativo',salary:160000,transport:10000,requirements:[],minMonths:0,benefits:'Horário compatível com estudos',description:'Uma primeira experiência com rotina administrativa.'},
  {id:'attendant',name:'Atendente de loja',salary:240000,transport:18000,requirements:['service'],minMonths:0,benefits:'Jornada regular',description:'Atendimento e organização de loja exigem a habilidade atendimento.'},
  {id:'creative',name:'Criador digital',salary:300000,transport:26000,requirements:['digital'],minMonths:1,benefits:'Horário flexível; renda contratual fixa neste cenário',description:'Produção digital com habilidade e experiência.'},
  {id:'support',name:'Assistente de operações',salary:280000,transport:40000,requirements:[],minMonths:1,benefits:'Treinamento interno e jornada integral',description:'O salário cresce, mas o deslocamento também custa mais.'},
  {id:'analyst',name:'Analista financeiro júnior',salary:340000,transport:24000,requirements:['finance'],minMonths:2,benefits:'Plano de desenvolvimento profissional',description:'Exige formação financeira e dois meses de experiência na cidade.'},
  {id:'supervisor',name:'Supervisor de atendimento',salary:380000,transport:35000,requirements:['service','leadership'],minMonths:3,benefits:'Liderança de equipe e jornada integral',description:'Uma promoção possível após desenvolver atendimento e liderança.'},
  {id:'developer',name:'Assistente de tecnologia',salary:430000,transport:22000,requirements:['digital','finance'],minMonths:3,benefits:'Regime híbrido fictício e formação contínua',description:'Combina competências digitais, organização financeira e três meses de experiência.'}
];

export const COURSES = [
  {id:'finance',name:'Organização e finanças',description:'Leitura de orçamento, planilhas e decisões de crédito.',cost:18000,duration:2,skill:'finance',skillName:'Finanças',requirements:[],icon:'chart'},
  {id:'digital',name:'Ferramentas digitais',description:'Ferramentas de trabalho, comunicação e criação de conteúdo.',cost:30000,duration:2,skill:'digital',skillName:'Competências digitais',requirements:[],icon:'book'},
  {id:'service',name:'Atendimento e comunicação',description:'Escuta, organização e relacionamento com o público.',cost:15000,duration:2,skill:'service',skillName:'Atendimento',requirements:[],icon:'message'},
  {id:'leadership',name:'Liderança na prática',description:'Planejamento de tarefas e colaboração em equipe.',cost:25000,duration:2,skill:'leadership',skillName:'Liderança',requirements:['service'],icon:'users'}
];

export const PRODUCTS = [
  {id:'headphones',name:'Fone de ouvido',description:'Seu fone atual funciona. Vale avaliar se esta compra precisa acontecer agora.',cashPrice:24000,installmentMonths:3,rateBps:200,assetValue:12000,category:'Desejo',icon:'headphones'},
  {id:'phone',name:'Celular novo',description:'Um modelo novo pode esperar se o aparelho atual ainda atende à rotina.',cashPrice:120000,installmentMonths:6,rateBps:200,assetValue:80000,category:'Desejo',icon:'phone'},
  {id:'laptop',name:'Notebook para estudar',description:'Uma ferramenta útil para cursos. Compare a necessidade com alternativas de acesso.',cashPrice:180000,installmentMonths:6,rateBps:150,assetValue:150000,category:'Ferramenta',icon:'book'}
];

export const GROCERY_BASKETS = [
  {id:'essential',name:'Lista essencial',description:'Alimentos e itens de higiene planejados. Sem os extras de impulso.',cost:25000,essential:25000,extras:0,items:['Arroz e feijão','Frutas e verduras','Proteínas','Higiene básica'],tag:'Menor preço do conjunto',icon:'checkcircle'},
  {id:'convenient',name:'Praticidade no dia a dia',description:'Mesma base essencial com alguns itens prontos para ganhar tempo.',cost:32000,essential:25000,extras:7000,items:['Base essencial','Alimentos prontos','Entrega'],tag:'R$ 70 a mais pela conveniência',icon:'clock'},
  {id:'impulse',name:'Carrinho sem lista',description:'Itens essenciais, snacks e produtos que não estavam nos planos.',cost:44000,essential:25000,extras:19000,items:['Base essencial','Snacks e bebidas','Produtos extras'],tag:'R$ 190 em itens adicionais',icon:'coins'}
];

export const FUNDS = [
  {id:'stable',name:'Cenário estável',description:'Variação didática de +0,5% por mês. Este exercício não representa um produto real ou uma garantia.',risk:'Baixo risco no cenário',rateBps:50,icon:'shield'},
  {id:'risky',name:'Cenário com oscilações',description:'Ciclo didático de −8%, +5%, −3% e +7% ao mês. Há perda possível; a sequência é conhecida para comparar decisões.',risk:'Maior risco no cenário',ratesBps:[-800,500,-300,700],icon:'chart'}
];

export const LIFE_START_YEAR = 2026;
export const SKILL_NAMES = {finance:'Finanças',digital:'Competências digitais',service:'Atendimento',leadership:'Liderança'};
