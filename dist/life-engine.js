import {TRAJECTORIES,AVATARS,GOALS,JOBS,COURSES,PRODUCTS,GROCERY_BASKETS,FUNDS,LIFE_START_YEAR} from './life-data.js';

const MAX_MONEY=1000000000;
const integer=(value,fallback=0,max=MAX_MONEY)=>Number.isSafeInteger(value)&&value>=0&&value<=max?value:fallback;
const signed=value=>Number.isSafeInteger(value)&&Math.abs(value)<=MAX_MONEY?value:0;
const text=(value,max=160)=>typeof value==='string'?value.slice(0,max):'';
const list=value=>Array.isArray(value)?value:[];
const byId=(items,id)=>items.find(item=>item.id===id);
const clone=value=>JSON.parse(JSON.stringify(value));
const uid=()=>globalThis.crypto?.randomUUID?.()||`life-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
const brl=value=>(value/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const safeID=value=>typeof value==='string'&&/^[\w-]{1,90}$/.test(value)&&!['__proto__','constructor','prototype'].includes(value);
const feedback=(title,concept,why,alternative,future)=>({title,concept,why,alternative,future});

export function creditQuote(principal,rateBps,months){
  if(!Number.isSafeInteger(principal)||principal<=0||principal>MAX_MONEY||!Number.isSafeInteger(rateBps)||rateBps<0||rateBps>1000||!Number.isSafeInteger(months)||months<1||months>120)return null;
  const rate=rateBps/10000;
  const payment=Math.round(rate?principal*rate/(1-Math.pow(1+rate,-months)):principal/months);
  let balance=principal;
  const schedule=[];
  for(let month=1;month<=months;month++){
    const interest=Math.round(balance*rate);
    const paid=month===months?balance+interest:Math.min(balance+interest,payment);
    const principalPaid=paid-interest;
    balance-=principalPaid;
    schedule.push({month,payment:paid,principal:principalPaid,interest,balance});
  }
  const total=schedule.reduce((sum,item)=>sum+item.payment,0);
  return {principal,rateBps,months,payment:schedule[0].payment,total,interest:total-principal,schedule};
}

function fixedExpenses(life){
  const path=byId(TRAJECTORIES,life.trajectory),job=byId(JOBS,life.job);
  return path.rent+path.utilities+job.transport;
}
function debtPayment(debt){return debt.remaining===1?debt.balance+Math.round(debt.balance*debt.rateBps/10000):Math.min(debt.payment,debt.balance+Math.round(debt.balance*debt.rateBps/10000));}
export function debtProjection(debt){
  let balance=debt.balance,remaining=Math.max(1,debt.remaining),total=0;
  const schedule=[];
  while(balance>0&&remaining>0){
    const interest=Math.round(balance*debt.rateBps/10000);
    const payment=remaining===1?balance+interest:Math.min(debt.payment,balance+interest);
    balance+=interest-payment;remaining--;total+=payment;
    schedule.push({month:schedule.length+1,payment,interest,principal:payment-interest,balance});
  }
  return {total,interest:total-debt.balance,schedule};
}
function journal(life,label,amount,kind,concept='Planejamento'){
  life.history.unshift({id:uid(),month:life.month,label,amount,kind,concept,cashAfter:life.cash});
  life.history=life.history.slice(0,180);
}
function chargeBill(life,amount,label,concept='Despesas essenciais'){
  const paid=Math.min(life.cash,amount),shortfall=amount-paid;
  life.cash-=paid;life.stats.expenses+=amount;
  if(paid)journal(life,label,-paid,'expense',concept);
  if(shortfall){life.arrears.push({id:uid(),label,amount:shortfall,dueMonth:life.month});journal(life,`${label}: valor pendente`,-shortfall,'payable','Conta vencida, sem novo empréstimo');}
  return shortfall;
}
function monthStart(life){
  const path=byId(TRAJECTORIES,life.trajectory),job=byId(JOBS,life.job);
  life.monthly={groceries:null,worked:false,budget:null,income:job.salary,expenses:0,interest:0,investmentReturn:0};
  life.cash+=job.salary;life.stats.income+=job.salary;
  journal(life,`Renda: ${job.name}`,job.salary,'income','Renda mensal');
  chargeBill(life,path.rent,'Moradia');
  chargeBill(life,path.utilities,'Água, energia e internet');
  chargeBill(life,job.transport,'Transporte');
  life.monthly.expenses=path.rent+path.utilities+job.transport;
  for(const pending of life.pendingExpenses.filter(item=>item.dueMonth<=life.month)){
    chargeBill(life,pending.amount,pending.label,'Consequência de decisão anterior');life.monthly.expenses+=pending.amount;
  }
  life.pendingExpenses=life.pendingExpenses.filter(item=>item.dueMonth>life.month);
  for(const debt of life.debts.filter(item=>item.balance>0&&item.nextDue<=life.month)){
    const interest=Math.round(debt.balance*debt.rateBps/10000),due=debtPayment(debt);
    debt.balance+=interest;
    const paid=Math.min(life.cash,due);
    life.cash-=paid;debt.balance-=paid;debt.overdue=due-paid;
    debt.remaining=debt.balance?Math.max(1,debt.remaining-1):0;
    debt.nextDue=life.month+1;
    life.stats.interest+=interest;life.monthly.interest+=interest;
    journal(life,`${debt.label}: parcela ${brl(paid)}; juros do mês ${brl(interest)}`,-paid,'debt','Amortização e juros sobre o saldo devedor');
    if(debt.overdue)journal(life,`${debt.label}: ${brl(debt.overdue)} da parcela não foi pago`,0,'notice','O saldo devedor já inclui o valor não amortizado; não há cobrança duplicada');
  }
  for(const investment of life.investments){
    const fund=byId(FUNDS,investment.fund),rateBps=fund.rateBps??fund.ratesBps[(life.month-2)%fund.ratesBps.length];
    const result=Math.round(investment.value*rateBps/10000);
    investment.value+=result;life.stats.investmentReturn+=result;life.monthly.investmentReturn+=result;
    journal(life,`${fund.name}: variação fictícia de ${(rateBps/100).toLocaleString('pt-BR')}%`,result,'return','Risco, retorno e juros compostos');
  }
  for(const enrollment of life.courses.filter(item=>!item.completedMonth)){
    enrollment.remaining=Math.max(0,enrollment.remaining-1);
    if(!enrollment.remaining){enrollment.completedMonth=life.month;const course=byId(COURSES,enrollment.course);if(!life.skills.includes(course.skill))life.skills.push(course.skill);journal(life,`Curso concluído: ${course.name}`,0,'education','Qualificação não garante contratação');}
  }
  life.event={...chooseEvent(life),resolved:false,choice:null};
}

export function createLife(options={}){
  const path=byId(TRAJECTORIES,options.trajectory)||TRAJECTORIES[0];
  const life={version:1,id:uid(),name:text(options.name,32).trim()||'Estudante',avatar:byId(AVATARS,options.avatar)?.id||AVATARS[0].id,trajectory:path.id,goal:byId(GOALS,options.goal)?.id||GOALS[0].id,month:1,year:LIFE_START_YEAR,cash:path.initialCash,reserve:0,goalSaved:0,goalAchieved:false,job:path.job,skills:[...path.skills],courses:[],debts:[],arrears:[],pendingExpenses:[],investments:[],assets:[],purchases:[],history:[],summaries:[],event:null,monthly:null,learning:{budget:false,creditCompared:false,wants:false,compound:false},completedMissions:[],stats:{initialCapital:path.initialCash,income:0,expenses:0,interest:0,investmentReturn:0,aidMonths:0,careerChanges:0},lastFeedback:null};
  journal(life,'Recursos iniciais da trajetória',path.initialCash,'initial','Condições de partida diferentes');
  monthStart(life);
  life.lastFeedback=feedback('Sua história começou.','Renda, despesas e oportunidades',`Você começou com ${brl(path.initialCash)}, recebeu ${brl(path.income)} de renda e contabilizou ${brl(fixedExpenses(life))} de despesas fixas. O saldo disponível já considera essas saídas.`, 'Visite o mercado, organize seu orçamento e compare os caminhos da cidade.','Rendas, custos e habilidades iniciais variam entre trajetórias. O patrimônio do jogo não determina sua pontuação de aprendizagem.');
  return life;
}

export function normalizeLife(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.version!==1||!byId(TRAJECTORIES,raw.trajectory))return null;
  const path=byId(TRAJECTORIES,raw.trajectory),month=Math.max(1,integer(raw.month,1,120));
  const validSkills=['finance','digital','service','leadership'];
  const life={version:1,id:safeID(raw.id)?raw.id:uid(),name:text(raw.name,32).trim()||'Estudante',avatar:byId(AVATARS,raw.avatar)?.id||AVATARS[0].id,trajectory:path.id,goal:byId(GOALS,raw.goal)?.id||GOALS[0].id,month,year:LIFE_START_YEAR+Math.floor((month-1)/12),cash:integer(raw.cash),reserve:integer(raw.reserve),goalSaved:integer(raw.goalSaved),goalAchieved:raw.goalAchieved===true,job:byId(JOBS,raw.job)?.id||path.job,skills:[...new Set(list(raw.skills).filter(id=>validSkills.includes(id)))],courses:[],debts:[],arrears:[],pendingExpenses:[],investments:[],assets:[],purchases:[...new Set(list(raw.purchases).filter(id=>byId(PRODUCTS,id)))],history:[],summaries:[],event:null,monthly:{groceries:null,worked:raw.monthly?.worked===true,budget:null,income:integer(raw.monthly?.income),expenses:integer(raw.monthly?.expenses),interest:integer(raw.monthly?.interest),investmentReturn:signed(raw.monthly?.investmentReturn)},learning:{budget:raw.learning?.budget===true,creditCompared:raw.learning?.creditCompared===true,wants:raw.learning?.wants===true,compound:raw.learning?.compound===true},completedMissions:[...new Set(list(raw.completedMissions).filter(id=>['budget','reserve','credit','wants','six-months','compound'].includes(id)))],stats:{initialCapital:integer(raw.stats?.initialCapital,path.initialCash),income:integer(raw.stats?.income),expenses:integer(raw.stats?.expenses),interest:integer(raw.stats?.interest),investmentReturn:signed(raw.stats?.investmentReturn),aidMonths:integer(raw.stats?.aidMonths,0,120),careerChanges:integer(raw.stats?.careerChanges,0,120)},lastFeedback:null};
  life.courses=list(raw.courses).filter(item=>item&&byId(COURSES,item.course)).slice(0,COURSES.length).filter((item,index,all)=>all.findIndex(other=>other.course===item.course)===index).map(item=>({course:item.course,remaining:integer(item.remaining,byId(COURSES,item.course).duration,2),startedMonth:Math.max(1,integer(item.startedMonth,1,month)),completedMonth:Number.isSafeInteger(item.completedMonth)&&item.completedMonth>=1&&item.completedMonth<=month?item.completedMonth:null}));
  // A jornada tem até 120 meses e três créditos ativos. Preservar ativos antes
  // do limite impede que contratos quitados apaguem uma obrigação posterior.
  const suppliedDebts=list(raw.debts).filter(item=>item&&safeID(item.id)&&Number.isSafeInteger(item.balance)&&item.balance>=0&&item.balance<=MAX_MONEY&&[100,150,200].includes(item.rateBps)&&Number.isSafeInteger(item.months)&&item.months>=1&&item.months<=12);
  const retainedDebts=suppliedDebts.length<=500?suppliedDebts:[...suppliedDebts.filter(item=>item.balance>0),...suppliedDebts.filter(item=>!item.balance)].slice(0,500);
  life.debts=retainedDebts.map(item=>({id:item.id,label:text(item.label,90)||'Crédito',balance:item.balance,rateBps:item.rateBps,months:item.months,remaining:item.balance?Math.max(1,integer(item.remaining,1,12)):0,payment:Math.max(1,integer(item.payment,1)),openedMonth:Math.max(1,integer(item.openedMonth,1,month)),nextDue:Math.max(month,integer(item.nextDue,month+1,121)),overdue:integer(item.overdue)}));
  for(const key of ['arrears','pendingExpenses'])life[key]=list(raw[key]).filter(item=>item&&safeID(item.id)&&Number.isSafeInteger(item.amount)&&item.amount>0&&item.amount<=MAX_MONEY).slice(0,80).map(item=>({id:item.id,label:text(item.label,100)||'Despesa',amount:item.amount,dueMonth:Math.max(1,integer(item.dueMonth,month,121))}));
  life.investments=list(raw.investments).filter(item=>item&&byId(FUNDS,item.fund)).slice(0,2).filter((item,index,all)=>all.findIndex(other=>other.fund===item.fund)===index).map(item=>({id:safeID(item.id)?item.id:item.fund,fund:item.fund,principal:integer(item.principal),value:integer(item.value),openedMonth:Math.max(1,integer(item.openedMonth,month,month))}));
  life.assets=list(raw.assets).filter(item=>item&&safeID(item.id)&&Number.isSafeInteger(item.value)&&item.value>=0&&item.value<=MAX_MONEY).slice(0,20).map(item=>({id:item.id,name:text(item.name,90)||'Bem virtual',value:item.value}));
  life.history=list(raw.history).filter(item=>item&&safeID(item.id)&&Number.isSafeInteger(item.amount)).slice(0,180).map(item=>({id:item.id,month:Math.max(1,integer(item.month,month,month)),label:text(item.label,200),amount:signed(item.amount),kind:['expense','income','initial','debt','payable','notice','return','education','transfer','credit','asset'].includes(item.kind)?item.kind:'notice',concept:text(item.concept,160),cashAfter:integer(item.cashAfter)}));
  life.summaries=list(raw.summaries).filter(item=>item&&Number.isSafeInteger(item.month)&&item.month>=1&&item.month<month).slice(-119).filter((item,index,all)=>all.findIndex(other=>other.month===item.month)===index).map(item=>({month:item.month,year:LIFE_START_YEAR+Math.floor((item.month-1)/12),cash:integer(item.cash),reserve:integer(item.reserve),goalSaved:integer(item.goalSaved),netWorth:signed(item.netWorth),income:integer(item.income),expenses:integer(item.expenses),interest:integer(item.interest),investmentReturn:signed(item.investmentReturn),debtPrincipal:integer(item.debtPrincipal)}));
  if(byId(GROCERY_BASKETS,raw.monthly?.groceries)||raw.monthly?.groceries==='support')life.monthly.groceries=raw.monthly.groceries;
  if(raw.monthly?.budget&&typeof raw.monthly.budget==='object')life.monthly.budget={leisure:integer(raw.monthly.budget.leisure),saving:integer(raw.monthly.budget.saving)};
  const allowedKinds=['repair','career','course','qualification','debt','community','reserve'];
  if(raw.event&&allowedKinds.includes(raw.event.kind)&&safeID(raw.event.id))life.event={id:raw.event.id,kind:raw.event.kind,amount:integer(raw.event.amount),job:byId(JOBS,raw.event.job)?.id||'support',course:byId(COURSES,raw.event.course)?.id||'finance',resolved:raw.event.resolved===true,choice:text(raw.event.choice,40)||null};
  else life.event={...chooseEvent(life),resolved:false,choice:null};
  if(raw.lastFeedback&&typeof raw.lastFeedback==='object')life.lastFeedback=Object.fromEntries(['title','concept','why','alternative','future'].map(key=>[key,text(raw.lastFeedback[key],700)]));
  return life;
}

export function jobEligibility(life,jobId){
  const job=byId(JOBS,jobId);if(!job)return {eligible:false,reasons:['Vaga não encontrada.']};
  const reasons=[];
  if(job.id===life.job)reasons.push('Esta já é a sua ocupação atual.');
  if(life.month-1<job.minMonths)reasons.push(`Experiência mínima: ${job.minMonths} ${job.minMonths===1?'mês':'meses'} na cidade.`);
  const missing=job.requirements.filter(skill=>!life.skills.includes(skill));
  if(missing.length)reasons.push(`Habilidades exigidas: ${missing.map(skill=>byId(COURSES,skill)?.skillName||skill).join(', ')}.`);
  return {eligible:reasons.length===0,reasons};
}

export function lifeMetrics(life){
  if(!life)return null;
  const job=byId(JOBS,life.job),goal=byId(GOALS,life.goal);
  const investments=life.investments.reduce((sum,item)=>sum+item.value,0),assets=life.assets.reduce((sum,item)=>sum+item.value,0),debtPrincipal=life.debts.reduce((sum,item)=>sum+item.balance,0),arrears=life.arrears.reduce((sum,item)=>sum+item.amount,0),pending=life.pendingExpenses.reduce((sum,item)=>sum+item.amount,0);
  const debtTotal=life.debts.reduce((sum,item)=>sum+debtProjection(item).total,0)+arrears;
  const monthlyDebt=life.debts.filter(item=>item.balance).reduce((sum,item)=>sum+debtPayment(item),0);
  const goalValue=life.goal==='reserve'?life.reserve+life.goalSaved:life.goal==='stability'?life.cash+life.reserve+life.goalSaved:life.goalSaved;
  return {cash:life.cash,reserve:life.reserve,goalSaved:life.goalSaved,investments,assets,debtPrincipal,debtTotal,arrears,pendingExpenses:pending,netWorth:life.cash+life.reserve+life.goalSaved+investments+assets-debtPrincipal-arrears-pending,income:job.salary,fixedExpenses:fixedExpenses(life),monthlyDebt,goalProgress:life.goalAchieved?100:Math.min(100,Math.round(goalValue/goal.target*100)),goalValue,job,goal,calendarMonth:(life.month-1)%12+1,year:life.year,completedMonths:life.month-1};
}

export function lifeMissions(life){
  const threshold=fixedExpenses(life)+GROCERY_BASKETS[0].cost;
  return [
    {id:'budget',title:'Meu primeiro orçamento',description:'Organize um plano viável com espaço para lazer e objetivos.',icon:'wallet',value:Number(life.learning.budget),target:1,xp:45,coins:15},
    {id:'reserve',title:'Uma margem para imprevistos',description:`Construa uma reserva de ${brl(threshold)}, um mês dos essenciais deste cenário.`,icon:'shield',value:life.reserve,target:threshold,xp:100,coins:35},
    {id:'credit',title:'O preço do crédito',description:'Compare duas propostas com o mesmo valor e prazo.',icon:'chart',value:Number(life.learning.creditCompared),target:1,xp:40,coins:15},
    {id:'wants',title:'O que entra no carrinho?',description:'Identifique os extras ou compre a lista essencial planejada.',icon:'coins',value:Number(life.learning.wants),target:1,xp:35,coins:10},
    {id:'six-months',title:'Seis meses de escolhas',description:'Conclua seis meses virtuais de planejamento.',icon:'flag',value:Math.min(6,life.month-1),target:6,xp:120,coins:40},
    {id:'compound',title:'O tempo também conta',description:'Resolva a atividade sobre juros compostos.',icon:'book',value:Number(life.learning.compound),target:1,xp:50,coins:20}
  ].map(mission=>({...mission,complete:life.completedMissions.includes(mission.id)||mission.value>=mission.target,percent:life.completedMissions.includes(mission.id)?100:Math.min(100,Math.round(mission.value/mission.target*100))}));
}

function chooseEvent(life){
  const base={id:`event-${life.month}`,kind:'community',amount:0,job:'support',course:'finance'};
  if(life.month===1)return {...base,kind:'repair',amount:45000};
  if(life.month===2)return {...base,kind:'career',job:'support'};
  if(life.month===3&&!life.skills.includes('finance')&&!life.courses.some(enrollment=>enrollment.course==='finance'))return {...base,kind:'course',course:'finance'};
  if(life.skills.includes('finance')&&life.month>=3&&life.job!=='analyst'&&life.job!=='developer'&&jobEligibility(life,'analyst').eligible)return {...base,kind:'qualification',job:'analyst'};
  if(life.debts.some(debt=>debt.balance)&&life.month%3===1)return {...base,kind:'debt'};
  if(life.month%3===0)return {...base,kind:'repair',amount:15000};
  if(life.reserve<fixedExpenses(life)&&life.month%2===0)return {...base,kind:'reserve'};
  return base;
}

export function getCurrentEvent(life){
  const event=life.event,job=byId(JOBS,event.job),course=byId(COURSES,event.course),currentJob=byId(JOBS,life.job);
  const common={id:event.id,kind:event.kind,resolved:event.resolved,choice:event.choice};
  if(event.kind==='repair'){
    const quote=creditQuote(event.amount,200,3);
    return {...common,title:event.amount===45000?'O equipamento parou. E agora?':'Um conserto entrou no caminho.',text:`Um equipamento necessário para estudar e trabalhar precisa de um conserto de ${brl(event.amount)}. Ele ainda funciona de forma limitada: você pode adiar uma vez até o próximo mês, mantendo a obrigação visível.`,choices:[{id:'cash',label:'Pagar com o saldo',hint:`Saída imediata de ${brl(event.amount)}.`},{id:'reserve',label:'Usar a reserva',hint:`A reserva cai ${brl(event.amount)}; depois será preciso repor.`},{id:'installment',label:'Parcelar com juros',hint:`3 parcelas, primeira de ${brl(quote.payment)}, a 2% ao mês. Total ${brl(quote.total)}. Começa no próximo mês.`},{id:'defer',label:'Adiar para o próximo mês',hint:`Compromisso de ${brl(event.amount)} será cobrado no início do próximo mês, sem juros.`}]};
  }
  if(event.kind==='career'||event.kind==='qualification')return {...common,title:event.kind==='qualification'?'Sua qualificação abriu uma porta.':'Salário maior significa sobra maior?',text:`Você pode concorrer a ${job.name}: salário ${brl(job.salary)} e transporte ${brl(job.transport)}. Hoje, ${currentJob.name} rende ${brl(currentJob.salary)} com ${brl(currentJob.transport)} de transporte. A seleção usa requisitos publicados; o curso não aumenta o salário sozinho.`,choices:[{id:'apply',label:'Participar da seleção',hint:'A contratação depende das habilidades e da experiência exigidas. Salário e transporte novos valem a partir do próximo mês.'},{id:'keep',label:'Continuar na ocupação atual',hint:'Mantenha a renda e os deslocamentos atuais e reavalie outras vagas depois.'}]};
  if(event.kind==='course')return {...common,title:'Investir em conhecimento cabe agora?',text:`A Universidade abriu a formação ${course.name}: ${brl(course.cost)} e ${course.duration} meses virtuais. Ao concluir, você terá a habilidade ${course.skillName.toLowerCase()}; novas vagas ainda exigirão experiência e candidatura.`,choices:[{id:'enroll',label:'Fazer a matrícula',hint:`Custo imediato de ${brl(course.cost)}. Formação sem aumento automático de renda.`},{id:'later',label:'Planejar para outra oportunidade',hint:'Preserve o saldo. O curso continuará disponível na Universidade.'}]};
  if(event.kind==='debt')return {...common,title:'Um compromisso merece atenção.',text:'Uma parcela assumida antes continua comprometendo sua renda. Você pode amortizar R$ 100 do saldo devedor mais antigo ou manter o plano de pagamentos. A amortização reduz a base dos juros futuros.',choices:[{id:'amortize',label:'Amortizar até R$ 100',hint:'O valor sai do saldo e reduz a dívida, sem cobrança adicional.'},{id:'keep',label:'Manter o plano atual',hint:'As parcelas continuam sendo processadas nos próximos meses.'}]};
  if(event.kind==='reserve')return {...common,title:'Um pouco antes do imprevisto.',text:'Sua reserva ainda não cobre um mês das despesas essenciais. Se R$ 100 couberem no saldo, você pode separar esse valor agora; guardar não aumenta o patrimônio, apenas muda onde o dinheiro fica.',choices:[{id:'save',label:'Separar R$ 100 na reserva',hint:'Transfere R$ 100 do saldo disponível para a reserva.'},{id:'plan',label:'Manter o saldo e rever o orçamento',hint:'Sem movimentação agora; a proteção continua do mesmo tamanho.'}]};
  return {...common,title:'Uma escolha fora do piloto automático.',text:'Há uma feira gratuita de formação e planejamento na Cidade Finova. Você pode participar para revisar suas prioridades ou usar esse tempo em um serviço extra disponível neste mês.',choices:[{id:'learn',label:'Participar e revisar o plano',hint:'Sem custo financeiro. Registra uma decisão de aprendizagem.'},{id:'work',label:'Fazer o serviço extra',hint:life.monthly.worked?'A renda extra deste mês já foi recebida; não será creditada novamente.':'Um serviço extra rende R$ 200 uma vez neste mês.'}]};
}

export function applyLifeAction(previous,action={}){
  const life=normalizeLife(previous);
  if(!life)return {ok:false,state:null,message:'Crie um personagem para começar.',feedback:null,rewards:[]};
  const rewards=[];
  const fail=message=>({ok:false,state:life,message,feedback:feedback('Vale rever os números.','Planejamento e limites do cenário',message,'Compare custos, use recursos já guardados ou busque a renda extra disponível.','Uma ação recusada não altera saldos, dívidas ou recompensas.'),rewards:[]});
  const finish=(message,detail)=>{
    for(const mission of lifeMissions(life))if(mission.complete&&!life.completedMissions.includes(mission.id)){life.completedMissions.push(mission.id);rewards.push({id:`life-mission-${mission.id}`,xp:mission.xp,coins:mission.coins,label:`FINOVA LIFE: ${mission.title}`});}
    life.lastFeedback=detail;
    return {ok:true,state:life,message,feedback:detail,rewards};
  };
  const validAmount=value=>Number.isSafeInteger(value)&&value>0&&value<=MAX_MONEY;
  const spend=(amount,label,concept)=>{
    if(life.cash<amount)return false;
    life.cash-=amount;life.stats.expenses+=amount;life.monthly.expenses+=amount;journal(life,label,-amount,'expense',concept);return true;
  };
  const registerDebt=(principal,rateBps,months,label)=>{
    if(life.debts.filter(debt=>debt.balance).length>=3||life.debts.reduce((sum,debt)=>sum+debt.balance,0)+principal>1000000)return null;
    const quote=creditQuote(principal,rateBps,months);if(!quote)return null;
    // Contratos quitados permanecem no histórico de transações, sem ocupar a
    // lista de obrigações quando um novo contrato é firmado.
    life.debts=life.debts.filter(debt=>debt.balance>0);
    life.debts.push({id:uid(),label,balance:principal,rateBps,months,remaining:months,payment:quote.payment,openedMonth:life.month,nextDue:life.month+1,overdue:0});return quote;
  };
  const enroll=course=>{
    if(life.courses.some(item=>item.course===course.id))return 'Você já está cursando ou concluiu esta formação.';
    if(life.courses.some(item=>!item.completedMonth))return 'Conclua o curso em andamento antes de iniciar outro.';
    if(course.requirements.some(skill=>!life.skills.includes(skill)))return 'Esta formação exige atendimento e comunicação antes da matrícula.';
    if(!spend(course.cost,`Matrícula: ${course.name}`,'Qualificação e custo de oportunidade'))return 'Saldo insuficiente para pagar a matrícula.';
    life.courses.push({course:course.id,remaining:course.duration,startedMonth:life.month,completedMonth:null});return null;
  };
  const applyJob=job=>{
    const eligibility=jobEligibility(life,job.id);if(!eligibility.eligible)return eligibility.reasons.join(' ');
    life.job=job.id;life.stats.careerChanges++;journal(life,`Seleção aprovada: ${job.name}. Nova renda a partir do mês ${life.month+1}.`,0,'notice','Qualificação, experiência e renda líquida de transporte');return null;
  };

  if(action.type==='groceries'){
    if(life.monthly.groceries)return fail('As compras essenciais deste mês já foram registradas.');
    if(['support','defer'].includes(action.basket)){
      life.monthly.groceries='support';life.stats.aidMonths++;
      journal(life,'Cesta básica cedida por uma rede de apoio fictícia',0,'notice','Redes de apoio e desigualdade de condições');
      return finish('Você encontrou apoio para o essencial, sem criar uma dívida.',feedback('Há caminhos para recomeçar.','Rede de apoio', 'Uma cesta básica foi cedida sem custo neste cenário. O saldo não mudou e nenhum empréstimo foi contratado.','Rever desejos, resgatar valores guardados ou buscar renda extra também pode abrir espaço no orçamento.','O apoio evita uma situação sem saída no jogo. Ele é uma simplificação educativa e não representa benefício garantido na vida real.'));
    }
    const basket=byId(GROCERY_BASKETS,action.basket);if(!basket)return fail('Escolha uma das listas de compras disponíveis.');
    if(!spend(basket.cost,`Supermercado: ${basket.name}`,'Necessidades, desejos e comparação de preços'))return fail('Saldo insuficiente para esta cesta. Compare a lista essencial, reorganize os recursos ou consulte o apoio emergencial.');
    life.monthly.groceries=basket.id;if(!basket.extras)life.learning.wants=true;
    return finish('Compras registradas. O efeito já aparece no saldo.',feedback('O carrinho também revela escolhas.','Consumo consciente',`${brl(basket.cost)} saíram do saldo. Essa lista inclui ${brl(basket.extras)} em conveniência ou itens extras além dos essenciais.`, 'Compare utilidade e tempo disponível. A lista essencial custa R$ 250 e o carrinho sem lista custa R$ 440.','A diferença pode ser destinada a outras metas; escolher praticidade também tem valor se couber no seu contexto.'));
  }
  if(action.type==='identifyWants'){
    if(action.answer!=='impulse')return fail('O carrinho sem lista tem R$ 190 além da base essencial. Compare os preços e tente novamente.');
    life.learning.wants=true;
    return finish('Você identificou os R$ 190 em itens adicionais.',feedback('Compare o conjunto.','Necessidades e desejos','A base essencial é a mesma nas três listas; o carrinho sem lista acrescenta R$ 190.','Itens extras podem ser planejados, sem comprometer o necessário.','Entender o custo antes de comprar ajuda a escolher conscientemente.'));
  }
  if(action.type==='transfer'){
    if(!['reserve','goal'].includes(action.target)||!['save','withdraw'].includes(action.direction)||!validAmount(action.amount))return fail('Use um destino válido e um valor positivo em centavos.');
    const field=action.target==='reserve'?'reserve':'goalSaved';
    if(action.direction==='save'){if(life.cash<action.amount)return fail('O valor a guardar supera o saldo disponível.');life.cash-=action.amount;life[field]+=action.amount;}
    else{if(life[field]<action.amount)return fail('O resgate supera o valor guardado nesse destino.');life[field]-=action.amount;life.cash+=action.amount;}
    journal(life,`${action.direction==='save'?'Aporte':'Resgate'}: ${field==='reserve'?'reserva de emergência':'objetivo financeiro'}`,action.direction==='save'?-action.amount:action.amount,'transfer','Organização de recursos');
    return finish('Transferência concluída; o patrimônio total foi preservado.',feedback('Cada valor tem um propósito.','Reserva e planejamento',`${brl(action.amount)} foram transferidos ${action.direction==='save'?'do saldo para o valor guardado':'do valor guardado para o saldo'}.`,'Você pode ajustar o valor para manter espaço para as contas e imprevistos.','Transferir não gera rendimento nem dinheiro novo; a diferença é a disponibilidade e a finalidade dos recursos.'));
  }
  if(action.type==='budget'){
    if(!Number.isSafeInteger(action.leisure)||action.leisure<0||!Number.isSafeInteger(action.saving)||action.saving<0)return fail('Use valores válidos e não negativos para lazer e objetivos.');
    const available=Math.max(0,life.monthly.income-fixedExpenses(life)-GROCERY_BASKETS[0].cost-lifeMetrics(life).monthlyDebt);
    if(action.leisure+action.saving>available)return fail(`Após fixos, cesta essencial e parcelas, o plano tem até ${brl(available)} para lazer e objetivos. Considere também pendências e imprevistos.`);
    life.monthly.budget={leisure:action.leisure,saving:action.saving};life.learning.budget=true;
    journal(life,`Plano: lazer ${brl(action.leisure)}; objetivos ${brl(action.saving)}`,0,'education','Orçamento mensal');
    return finish('Orçamento organizado. Este plano não movimenta o dinheiro automaticamente.',feedback('Dar um destino é o primeiro passo.','Orçamento e prioridades',`Seu plano separa ${brl(action.leisure)} para lazer e ${brl(action.saving)} para objetivos, depois da base de despesas.`,'Revise o plano se houver imprevistos, contas pendentes ou mudança de emprego.','O orçamento é uma intenção: os aportes e as compras precisam ser realizados nas respectivas atividades.'));
  }
  if(action.type==='compareCredit'){
    if(!validAmount(action.principal)||action.principal<10000||action.principal>500000||![3,6,12].includes(action.months))return fail('Compare de R$ 100 a R$ 5.000 em 3, 6 ou 12 meses.');
    life.learning.creditCompared=true;
    const first=creditQuote(action.principal,100,action.months),second=creditQuote(action.principal,200,action.months);
    return finish('Propostas comparadas, sem contratar crédito.',feedback('A taxa muda o custo total.','Juros e sistema Price',`Para ${brl(action.principal)} em ${action.months} meses, 1% ao mês totaliza ${brl(first.total)} e 2% totaliza ${brl(second.total)}. A diferença é ${brl(second.total-first.total)}.`,'Compare também a necessidade do crédito e o espaço para parcelas no orçamento.','As hipóteses usam juros sobre o saldo devedor, sem taxas adicionais, seguros ou impostos. Nenhum empréstimo foi contratado nesta comparação.'));
  }
  if(action.type==='loan'){
    if(action.confirmed!==true)return fail('Confirme explicitamente o valor e o custo do crédito antes de contratar.');
    if(!validAmount(action.principal)||action.principal<10000||action.principal>500000||![3,6,12].includes(action.months)||![100,200].includes(action.rateBps))return fail('Escolha de R$ 100 a R$ 5.000, prazo de 3, 6 ou 12 meses e uma das duas taxas do cenário.');
    const quote=registerDebt(action.principal,action.rateBps,action.months,'Empréstimo Banco Finova');
    if(!quote)return fail('O cenário permite até três créditos ativos e R$ 10.000 de saldo devedor. Reorganize os compromissos existentes antes de contratar outro.');
    life.cash+=action.principal;journal(life,'Empréstimo contratado: crédito recebido',action.principal,'credit','Crédito não é renda');
    return finish('Crédito contratado com autorização. A primeira parcela vence no próximo mês.',feedback('Saldo maior, compromisso novo.','Crédito e amortização',`${brl(action.principal)} entraram no saldo e também no saldo devedor. A primeira parcela estimada é ${brl(quote.payment)}; o total previsto é ${brl(quote.total)}.`,'Compare reduzir o valor, adiar uma compra ou usar uma reserva disponível.','O patrimônio líquido não aumenta com o empréstimo. Juros serão reconhecidos mês a mês e as parcelas reduzirão o dinheiro disponível.'));
  }
  if(action.type==='buy'){
    const product=byId(PRODUCTS,action.product);if(!product)return fail('Produto não encontrado.');
    if(life.purchases.includes(product.id))return fail('Você já comprou este produto nesta jornada.');
    if(action.payment==='cash'){if(!spend(product.cashPrice,`Shopping: ${product.name}`,'Consumo e custo de oportunidade'))return fail('Saldo insuficiente para pagar à vista. Nenhuma dívida foi criada.');}
    else if(action.payment==='installment'){
      if(action.confirmed!==true)return fail('Confirme o parcelamento e o total antes de assumir a obrigação.');
      if(!registerDebt(product.cashPrice,product.rateBps,product.installmentMonths,`Shopping: ${product.name}`))return fail('Seu limite de operações de crédito no cenário foi atingido.');
      life.stats.expenses+=product.cashPrice;life.monthly.expenses+=product.cashPrice;journal(life,`Compra parcelada: ${product.name}`,0,'notice','Preço financiado registrado como dívida; sem saída de caixa hoje');
    }else return fail('Escolha pagamento à vista ou parcelado.');
    life.purchases.push(product.id);life.assets.push({id:`product-${product.id}`,name:product.name,value:product.assetValue});
    const quote=creditQuote(product.cashPrice,product.rateBps,product.installmentMonths);
    return finish('Compra concluída. O bem e seus compromissos foram atualizados.',feedback('A compra continua no seu plano.','Consumo, patrimônio e parcelas',action.payment==='cash'?`${brl(product.cashPrice)} saíram do saldo. O valor de revenda didático do bem é ${brl(product.assetValue)}.`:`Você assumiu ${brl(product.cashPrice)} de principal, em ${product.installmentMonths} parcelas. O total com juros previsto é ${brl(quote.total)}.`,'Esperar, usar o produto atual ou buscar um modelo mais simples preserva recursos para outras prioridades.','O valor de uso não é o mesmo que valor de revenda. Parcelas comprometem renda futura; produtos comprados não geram salário automaticamente.'));
  }
  if(action.type==='invest'){
    const fund=byId(FUNDS,action.fund);if(!fund||!validAmount(action.amount)||action.amount<1000||action.amount>500000)return fail('Escolha um cenário e aplique de R$ 10 a R$ 5.000 por operação.');
    if(life.cash<action.amount)return fail('Saldo insuficiente para o aporte.');
    life.cash-=action.amount;
    const position=life.investments.find(item=>item.fund===fund.id);
    if(position){position.principal+=action.amount;position.value+=action.amount;}else life.investments.push({id:fund.id,fund:fund.id,principal:action.amount,value:action.amount,openedMonth:life.month});
    journal(life,`Aporte: ${fund.name}`,-action.amount,'transfer','Alocação e risco');
    return finish('Aporte realizado. O valor saiu do saldo e entrou nos investimentos.',feedback('Aplicar é transferir, depois observar.','Risco, rentabilidade e liquidez',`${brl(action.amount)} foram aplicados no ${fund.name.toLowerCase()}. A primeira variação ocorre ao avançar o mês.`,'Dinheiro necessário para contas próximas pode precisar permanecer disponível. Compare os cenários antes de decidir.','O cenário estável usa +0,5% ao mês; o cenário de oscilação alterna −8%, +5%, −3% e +7%. São regras didáticas, não previsões.'));
  }
  if(action.type==='redeem'){
    const index=life.investments.findIndex(item=>item.id===action.investment);if(index<0)return fail('Investimento não encontrado ou já resgatado.');
    const position=life.investments[index];life.cash+=position.value;life.investments.splice(index,1);
    journal(life,`Resgate: ${byId(FUNDS,position.fund).name}`,position.value,'transfer','Liquidez e resultado acumulado');
    return finish('Resgate concluído pelo valor atual do cenário.',feedback('O resultado acompanha o resgate.','Valor aplicado e valor atual',`Você aplicou ${brl(position.principal)} e resgatou ${brl(position.value)}. Resultado acumulado: ${brl(position.value-position.principal)}.`,'Compare resgatar tudo com manter uma parte para objetivos de maior prazo.','O resgate não cria patrimônio novo. Ele transforma a posição atual em saldo disponível, sem taxas neste exercício.'));
  }
  if(action.type==='enroll'){
    const course=byId(COURSES,action.course);if(!course)return fail('Curso não encontrado.');
    const error=enroll(course);if(error)return fail(error);
    return finish('Matrícula confirmada. A formação começa neste mês.',feedback('Um curso abre possibilidades.','Qualificação e custo de oportunidade',`A matrícula custou ${brl(course.cost)} e exige ${course.duration} avanços mensais para concluir a habilidade ${course.skillName.toLowerCase()}.`,'Compare o custo com o saldo para contas e o tempo necessário para desenvolver a habilidade.','Ao concluir, vagas poderão ser desbloqueadas. A renda só muda após candidatura aprovada pelos critérios de cada vaga.'));
  }
  if(action.type==='applyJob'){
    const job=byId(JOBS,action.job);if(!job)return fail('Vaga não encontrada.');
    const old=byId(JOBS,life.job),error=applyJob(job);if(error)return fail(error);
    rewards.push({id:`life-career-${job.id}`,xp:50,coins:15,label:`FINOVA LIFE: seleção para ${job.name}`});
    return finish('Seleção aprovada pelos requisitos publicados. A mudança financeira vale no próximo mês.',feedback('O salário não conta a história inteira.','Carreira e renda disponível',`A renda mensal passa de ${brl(old.salary)} para ${brl(job.salary)}, e o transporte de ${brl(old.transport)} para ${brl(job.transport)}.`,'Compare também o horário, os benefícios e a compatibilidade com a sua trajetória.','O novo salário e o novo transporte serão processados no próximo início de mês; não há segundo salário neste mês.'));
  }
  if(action.type==='work'){
    if(life.monthly.worked)return fail('O serviço extra deste mês já foi realizado.');
    life.monthly.worked=true;life.cash+=20000;life.stats.income+=20000;life.monthly.income+=20000;journal(life,'Serviço extra na comunidade',20000,'income','Renda extra e limites de tempo');
    return finish('Serviço extra concluído: R$ 200 no saldo.',feedback('Renda extra tem limite.','Receitas e planejamento','Este serviço fictício gerou R$ 200 e está disponível apenas uma vez por mês.','Reorganizar despesas também pode ajudar; não é preciso depender de uma renda incerta para fechar o plano.','No próximo mês, a oportunidade é renovada. Esse valor não aumenta seu salário-base.'));
  }
  if(action.type==='payArrears'){
    if(!validAmount(action.amount)||life.cash<action.amount)return fail('Escolha um valor positivo que caiba no saldo para quitar pendências.');
    const total=life.arrears.reduce((sum,item)=>sum+item.amount,0);if(!total)return fail('Não há contas domésticas vencidas para pagar.');
    if(action.amount>total)return fail(`O total pendente é ${brl(total)}. Não pague além desse valor.`);
    let remaining=action.amount;
    for(const payable of life.arrears){const paid=Math.min(remaining,payable.amount);payable.amount-=paid;remaining-=paid;if(!remaining)break;}
    life.arrears=life.arrears.filter(item=>item.amount>0);life.cash-=action.amount;
    journal(life,'Pagamento de contas pendentes',-action.amount,'debt','Regularização sem juros adicionais');
    return finish('Pendências reduzidas. Nenhum juro foi acrescentado às contas domésticas.',feedback('Retomar o controle é possível.','Obrigações e fluxo de caixa',`${brl(action.amount)} saíram do saldo e reduziram contas que já estavam registradas como pendentes.`,'Você pode pagar aos poucos, priorizando necessidades e mantendo um plano viável.','O pagamento não conta a despesa duas vezes. Ele reduz saldo disponível e obrigação no mesmo valor.'));
  }
  if(action.type==='compound'){
    if(action.answer!==12100)return fail('Com juros compostos: R$ 100 × 1,10 × 1,10 = R$ 121. No segundo período, os juros também incidem sobre os R$ 10 anteriores. Tente novamente.');
    life.learning.compound=true;
    return finish('Isso mesmo: R$ 121,00 após dois períodos.',feedback('Os juros entram na próxima base.','Juros compostos','R$ 100 a 10% por período viram R$ 110 no primeiro e R$ 121 no segundo. São R$ 21 de juros no total.','Nos juros simples, a base continuaria sendo R$ 100 e o total seria R$ 120.','O exemplo usa uma taxa fictícia. A mesma dinâmica pode fazer aplicações ou dívidas crescerem ao longo do tempo.'));
  }
  if(action.type==='buyGoal'){
    if(life.goalAchieved)return fail('Você já conquistou este objetivo nesta jornada.');
    const goal=byId(GOALS,life.goal);
    if(goal.id==='reserve'){
      if(life.reserve+life.goalSaved<goal.target)return fail(`Forme ${brl(goal.target)} entre reserva e objetivo antes de concluir.`);
      life.reserve+=life.goalSaved;life.goalSaved=0;
    }else if(goal.id==='stability'){
      const metrics=lifeMetrics(life);if(metrics.cash+metrics.reserve+metrics.goalSaved<goal.target||metrics.debtPrincipal||metrics.arrears||metrics.pendingExpenses)return fail(`Para concluir, forme ${brl(goal.target)} em recursos disponíveis e guardados e quite dívidas e pendências.`);
    }else{
      if(life.goalSaved<goal.target)return fail(`O objetivo exige ${brl(goal.target)} guardados na meta.`);
      life.goalSaved-=goal.target;life.stats.expenses+=goal.target;life.monthly.expenses+=goal.target;
      if(goal.asset)life.assets.push({id:`goal-${goal.id}`,name:goal.name,value:goal.target});
    }
    life.goalAchieved=true;journal(life,`Objetivo conquistado: ${goal.name}`,0,'asset','Objetivos e planejamento de longo prazo');
    rewards.push({id:`life-goal-${goal.id}`,xp:100,coins:35,label:`FINOVA LIFE: ${goal.name}`});
    return finish('Seu objetivo saiu do plano e virou uma conquista.',feedback('Uma conquista feita de escolhas.','Objetivos financeiros',`${goal.name} foi conquistado. ${goal.asset?'O valor virou um bem patrimonial fictício, sem gerar renda automática.':goal.id==='college'?'O valor foi usado na formação; educação é uma despesa que pode gerar oportunidades futuras.':'A margem continua guardada e disponível para sua proteção.'}`,'Você pode continuar a simulação e observar como preservar essa conquista.','Concluir um objetivo não elimina a necessidade de acompanhar contas, riscos e compromissos.'));
  }
  if(action.type==='event'){
    if(life.event.resolved)return fail('Você já tomou uma decisão para o acontecimento deste mês.');
    const event=life.event,choice=action.choice;
    if(!getCurrentEvent(life).choices.some(option=>option.id===choice))return fail('Escolha uma das alternativas do acontecimento.');
    let detail;
    if(event.kind==='repair'){
      if(choice==='cash'){if(!spend(event.amount,'Conserto de equipamento','Imprevistos e planejamento'))return fail('Saldo insuficiente para pagar o conserto. Avalie reserva, crédito explícito ou adiamento.');}
      if(choice==='reserve'){if(life.reserve<event.amount)return fail('A reserva ainda não cobre este conserto. Escolha outra alternativa.');life.reserve-=event.amount;life.stats.expenses+=event.amount;life.monthly.expenses+=event.amount;journal(life,'Conserto pago com a reserva',-event.amount,'expense','A reserva cumpriu seu papel');}
      if(choice==='installment'){if(!registerDebt(event.amount,200,3,'Conserto do equipamento'))return fail('O limite de crédito do cenário foi atingido. Adiar ainda é uma alternativa.');life.stats.expenses+=event.amount;life.monthly.expenses+=event.amount;journal(life,'Conserto parcelado: obrigação assumida',0,'notice','Crédito explicitamente escolhido');}
      if(choice==='defer'){life.pendingExpenses.push({id:uid(),label:'Conserto adiado no mês anterior',amount:event.amount,dueMonth:life.month+1});journal(life,'Conserto adiado: compromisso para o próximo mês',0,'notice','Consequências futuras');}
      detail=feedback('O imprevisto entrou no seu planejamento.','Reserva, crédito e escolhas no tempo',choice==='defer'?`O conserto de ${brl(event.amount)} será cobrado no próximo mês. O saldo de hoje ficou igual e o compromisso já reduz o patrimônio líquido.`:choice==='installment'?`O conserto foi financiado em 3 meses a 2% ao mês. A primeira parcela vence no próximo mês.`:`O conserto de ${brl(event.amount)} foi pago ${choice==='reserve'?'com a reserva':'com o saldo'}.`,'Uma reserva disponível evita juros; adiar preserva caixa hoje, mas deixa uma obrigação futura.','Se o saldo não cobrir uma conta recorrente, o restante ficará visível como pendência, sem empréstimo automático.');
    }else if(event.kind==='career'||event.kind==='qualification'){
      const old=byId(JOBS,life.job),job=byId(JOBS,event.job);
      if(choice==='apply'){const error=applyJob(job);if(error)return fail(error);rewards.push({id:`life-career-${job.id}`,xp:50,coins:15,label:`FINOVA LIFE: seleção para ${job.name}`});}
      journal(life,choice==='keep'?'Decisão: manter ocupação atual':'Decisão: aceitar nova oportunidade',0,'notice','Salário, transporte e requisitos');
      detail=feedback('A oportunidade foi comparada.','Renda disponível e carreira',choice==='apply'?`Você cumpriu os critérios de ${job.name}. Salário líquido de transporte: ${brl(job.salary-job.transport)}, ante ${brl(old.salary-old.transport)} na ocupação anterior.`:`Você manteve ${old.name}, com ${brl(old.salary-old.transport)} após o transporte.`,'Olhe também o tempo de deslocamento, o horário, os benefícios e a compatibilidade com estudos.','Qualquer alteração de salário e transporte entra no próximo mês. O curso e a proposta não criam um pagamento extra agora.');
    }else if(event.kind==='course'){
      const course=byId(COURSES,event.course);
      if(choice==='enroll'){const error=enroll(course);if(error)return fail(error);}
      journal(life,choice==='enroll'?`Decisão: iniciar ${course.name}`:'Decisão: planejar a formação para depois',0,'education','Custo de oportunidade e qualificação');
      detail=feedback('A formação ganhou um lugar no seu plano.','Capital humano e planejamento',choice==='enroll'?`A matrícula de ${brl(course.cost)} foi paga. A habilidade será concluída depois de ${course.duration} avanços mensais.`:'Você preservou o saldo e poderá fazer a matrícula pela Universidade depois.','Compare tempo de formação, renda disponível e requisitos das vagas.','Concluir um curso libera possibilidades; contratar-se depende dos requisitos e de uma candidatura. Não há aumento automático.');
    }else if(event.kind==='debt'){
      const debt=life.debts.find(item=>item.balance>0);
      if(choice==='amortize'){
        if(!debt)return fail('Não há saldo devedor para amortizar.');const amount=Math.min(10000,debt.balance);
        if(life.cash<amount)return fail(`Você precisa de ${brl(amount)} no saldo para esta amortização.`);
        life.cash-=amount;debt.balance-=amount;debt.overdue=Math.max(0,debt.overdue-amount);if(!debt.balance)debt.remaining=0;
        journal(life,`Amortização extraordinária: ${debt.label}`,-amount,'debt','Menor saldo gera menos juros futuros');
      }
      detail=feedback('O compromisso foi revisado.','Amortização e custo futuro',choice==='amortize'?'O saldo da dívida foi reduzido com um pagamento extraordinário.':'Seu calendário de parcelas foi mantido.','Amortizar reduz a base de juros, mas é preciso preservar dinheiro para necessidades.','As próximas parcelas não serão cobradas duas vezes. O cálculo usa o saldo devedor que realmente permanece.');
    }else if(event.kind==='reserve'){
      if(choice==='save'){if(life.cash<10000)return fail('Separe R$ 100 apenas se houver esse valor no saldo. Você pode escolher rever o plano.');life.cash-=10000;life.reserve+=10000;journal(life,'Reserva: aporte após reflexão',-10000,'transfer','Preparação para imprevistos');}
      detail=feedback('A proteção entrou na conversa.','Reserva de emergência',choice==='save'?'R$ 100 foram transferidos do saldo para a reserva, sem alterar o patrimônio.':'Você manteve o saldo disponível e poderá ajustar o orçamento depois.','Uma meta pode começar pequena e crescer com a renda disponível.','Reserva pede acesso e preservação de recursos. A meta do jogo é uma etapa inicial de aprendizagem.');
    }else{
      if(choice==='work'&&!life.monthly.worked){life.monthly.worked=true;life.cash+=20000;life.stats.income+=20000;life.monthly.income+=20000;journal(life,'Serviço extra escolhido na feira',20000,'income','Renda extra');}
      else journal(life,'Participação na feira de planejamento',0,'education','Conhecimento e revisão de prioridades');
      detail=feedback('Seu tempo também é um recurso.','Custo de oportunidade',choice==='work'?'O serviço extra deste mês foi considerado uma única vez; não há crédito duplicado se você já o realizou.':'A feira gratuita permitiu refletir sobre o plano, sem custo financeiro.','Às vezes a prioridade será renda; em outras situações, formação e descanso.','A decisão não garante mudanças de salário. O próximo mês traz outra oportunidade de revisar suas escolhas.');
    }
    life.event.resolved=true;life.event.choice=choice;
    rewards.push({id:`life-event-${life.month}`,xp:20,coins:5,label:`FINOVA LIFE: decisão do mês ${life.month}`});
    return finish('Decisão registrada. Veja os efeitos de agora e do próximo mês.',detail);
  }
  if(action.type==='advance'){
    if(life.month>=120)return fail('Você chegou ao limite de 120 meses desta jornada. Sua evolução permanece salva.');
    if(!life.monthly.groceries)return fail('Visite o Supermercado e planeje a compra essencial. Se faltar saldo, existe uma rede de apoio fictícia para retomar o plano.');
    if(!life.event.resolved)return fail('Escolha uma alternativa para o acontecimento deste mês antes de avançar.');
    const metrics=lifeMetrics(life),closedMonth=life.month;
    life.summaries.push({month:closedMonth,year:life.year,cash:life.cash,reserve:life.reserve,goalSaved:life.goalSaved,netWorth:metrics.netWorth,income:life.monthly.income,expenses:life.monthly.expenses,interest:life.monthly.interest,investmentReturn:life.monthly.investmentReturn,debtPrincipal:metrics.debtPrincipal});
    const beforeCourses=life.courses.filter(item=>item.completedMonth).map(item=>item.course);
    life.month++;life.year=LIFE_START_YEAR+Math.floor((life.month-1)/12);monthStart(life);
    for(const course of life.courses.filter(item=>item.completedMonth&&!beforeCourses.includes(item.course)))rewards.push({id:`life-course-${course.course}`,xp:60,coins:20,label:`FINOVA LIFE: curso ${byId(COURSES,course.course).name}`});
    rewards.push({id:`life-month-${closedMonth}`,xp:40,coins:10,label:`FINOVA LIFE: planejamento do mês ${closedMonth}`});
    const arrears=lifeMetrics(life).arrears;
    return finish(`Mês ${closedMonth} concluído. Você está no mês ${life.month}.`,feedback('Um mês termina, as escolhas continuam.','Fluxo de caixa e evolução patrimonial',`A renda do novo mês foi recebida uma vez. Moradia, serviços, transporte, parcelas e compromissos adiados foram processados. ${arrears?`${brl(arrears)} em contas ficaram pendentes, sem empréstimo automático.`:'As contas recorrentes foram cobertas pelo saldo disponível.'}`,'Compare o resumo do mês anterior, os juros e o patrimônio antes de definir novas compras.','Investimentos foram atualizados pelos cenários fictícios e cursos avançaram um período. O próximo salário só chega ao avançar outro mês.'));
  }
  return fail('Atividade não reconhecida. Escolha uma ação disponível na Cidade Finova.');
}
