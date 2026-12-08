const SIM_SALARY = 200000;
const SIM_BILLS = [{id:'rent',label:'Aluguel',amount:70000,icon:'home'},{id:'food',label:'Alimentação',amount:40000,icon:'basket'},{id:'transport',label:'Transporte',amount:15000,icon:'route'}];
const SIM_EVENTS = [{title:'O celular precisa de reparo',description:'Você usa o celular para estudar e o conserto custa R$ 180. Como vai resolver?',amount:18000},{title:'Uma consulta inesperada',description:'Uma despesa de saúde de R$ 220 entrou no orçamento. Escolha de onde tirar esse valor.',amount:22000},{title:'A bicicleta quebrou',description:'Seu transporte precisa de um reparo de R$ 150. É hora de reorganizar as contas.',amount:15000}];
const simMoney = value => (value/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const simEscape = value => String(value).replace(/[&<>"']/g,letter=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[letter]));
const safeInteger = (value,fallback=0,max=1000000000) => Number.isSafeInteger(value)&&value>=0&&value<=max?value:fallback;

export function createSimulator(){return {version:1,month:1,salaryReceived:false,cash:0,savings:0,reserve:0,paid:[],purchase:null,eventResolved:false,worked:false,investment:null,monthsCompleted:0,totalSpent:0,totalIncome:0,totalReturn:0,history:[],lastReport:null};}

export function normalizeSimulator(raw){
 const base=createSimulator();if(!raw||typeof raw!=='object'||Array.isArray(raw))return base;
 const result={...base,month:Math.max(1,safeInteger(raw.month,1,120)),salaryReceived:raw.salaryReceived===true,cash:safeInteger(raw.cash),savings:safeInteger(raw.savings),reserve:safeInteger(raw.reserve),paid:SIM_BILLS.filter(bill=>Array.isArray(raw.paid)&&raw.paid.includes(bill.id)).map(bill=>bill.id),purchase:['leisure','headphones'].includes(raw.purchase)?raw.purchase:null,eventResolved:raw.eventResolved===true,worked:raw.worked===true,monthsCompleted:safeInteger(raw.monthsCompleted,0,119),totalSpent:safeInteger(raw.totalSpent),totalIncome:safeInteger(raw.totalIncome),totalReturn:Number.isSafeInteger(raw.totalReturn)?raw.totalReturn:0,history:Array.isArray(raw.history)?raw.history.slice(0,45).filter(item=>item&&typeof item.label==='string'&&Number.isSafeInteger(item.amount)).map(item=>({label:item.label.slice(0,120),amount:item.amount,month:Math.max(1,safeInteger(item.month,1,120)),kind:['income','expense','transfer','return'].includes(item.kind)?item.kind:'transfer'})):[]};
 result.monthsCompleted=result.month-1;
 if(Math.abs(result.totalReturn)>1000000000)result.totalReturn=0;
 if(raw.investment&&Number.isSafeInteger(raw.investment.amount)&&raw.investment.amount>=1000&&raw.investment.amount<=50000&&Number.isSafeInteger(raw.investment.profit)&&Math.abs(raw.investment.profit)<=raw.investment.amount)result.investment={amount:raw.investment.amount,profit:raw.investment.profit,risky:raw.investment.risky===true};
 if(raw.lastReport&&Number.isSafeInteger(raw.lastReport.month))result.lastReport={month:raw.lastReport.month,cash:safeInteger(raw.lastReport.cash),savings:safeInteger(raw.lastReport.savings),reserve:safeInteger(raw.lastReport.reserve),spent:safeInteger(raw.lastReport.spent)};
 return result;
}

export function simulatorAction(previous,action){
 const next=normalizeSimulator(previous);const failure=message=>({ok:false,state:next,message});
 const record=(label,amount,kind)=>{next.history.unshift({label,amount,kind,month:next.month});next.history=next.history.slice(0,45);};
 const spend=(amount,label)=>{if(next.cash<amount)return false;next.cash-=amount;next.totalSpent+=amount;record(label,-amount,'expense');return true;};
 if(action.type==='salary'){
  if(next.salaryReceived)return failure('Você já recebeu o salário deste mês.');
  next.cash+=SIM_SALARY;next.totalIncome+=SIM_SALARY;next.salaryReceived=true;record('Salário virtual',SIM_SALARY,'income');
  return {ok:true,state:next,message:'Salário recebido: R$ 2.000 virtuais. Agora, organize seu mês!'};
 }
 if(!next.salaryReceived)return failure('Receba seu salário virtual para começar este mês.');
 if(action.type==='bill'){
  const bill=SIM_BILLS.find(item=>item.id===action.id);if(!bill)return failure('Selecione uma despesa válida.');
  if(next.paid.includes(bill.id))return failure('Esta conta já foi paga neste mês.');
  if(!spend(bill.amount,bill.label))return failure('Saldo insuficiente. Resgate um valor guardado para pagar esta conta.');
  next.paid.push(bill.id);return {ok:true,state:next,message:`${bill.label} pago. Seu saldo foi atualizado.`};
 }
 if(action.type==='transfer'){
  if(!['savings','reserve'].includes(action.target))return failure('Escolha uma meta válida.');
  if(!Number.isSafeInteger(action.amount)||action.amount<=0||action.amount>10000000)return failure('Informe um valor válido, maior que zero, com até duas casas decimais.');
  if(action.withdraw){if(next[action.target]<action.amount)return failure('Você não tem esse valor guardado.');next[action.target]-=action.amount;next.cash+=action.amount;record(`Resgate de ${action.target==='reserve'?'reserva':'poupança'}`,action.amount,'transfer');}
  else {if(next.cash<action.amount)return failure('O valor é maior que o saldo disponível.');next.cash-=action.amount;next[action.target]+=action.amount;record(`Aporte em ${action.target==='reserve'?'reserva':'poupança'}`,-action.amount,'transfer');}
  return {ok:true,state:next,message:action.withdraw?'Valor resgatado para seu saldo disponível.':'Meta atualizada! Guardar é separar o dinheiro, sem criar uma despesa.'};
 }
 if(action.type==='purchase'){
  if(next.purchase)return failure('Você já fez uma compra opcional neste mês.');
  const purchase={leisure:{amount:12000,label:'Passeio com amigos'},headphones:{amount:25000,label:'Fone de ouvido'}}[action.id];if(!purchase)return failure('Escolha uma compra válida.');
  if(!spend(purchase.amount,purchase.label))return failure('Saldo insuficiente para esta compra. Avalie suas prioridades.');
  next.purchase=action.id;return {ok:true,state:next,message:'Compra registrada. Lazer também cabe no plano, quando as prioridades estão cobertas.'};
 }
 if(action.type==='event'){
  if(next.eventResolved)return failure('Este imprevisto já foi resolvido.');
  const event=SIM_EVENTS[(next.month-1)%SIM_EVENTS.length];
  if(action.source==='reserve'){if(next.reserve<event.amount)return failure('Sua reserva ainda não cobre o imprevisto. Você pode completar a reserva ou usar o saldo.');next.reserve-=event.amount;next.totalSpent+=event.amount;record('Imprevisto pago com a reserva',-event.amount,'expense');}
  else if(action.source==='cash'){if(!spend(event.amount,'Imprevisto pago com saldo'))return failure('Saldo insuficiente. Resgate uma parte do dinheiro guardado ou faça a atividade extra.');}
  else return failure('Escolha como pagar o imprevisto.');
  next.eventResolved=true;return {ok:true,state:next,message:action.source==='reserve'?'Sua reserva cumpriu o papel de proteger o orçamento. Planeje repor esse valor.':'Imprevisto resolvido. Uma reserva pode proteger o seu próximo mês.'};
 }
 if(action.type==='work'){
  if(next.worked)return failure('Você já concluiu a atividade extra deste mês.');
  next.worked=true;next.cash+=20000;next.totalIncome+=20000;record('Atividade extra virtual',20000,'income');return {ok:true,state:next,message:'Você recebeu R$ 200 virtuais pela atividade extra. Renda adicional ajuda, mas o planejamento continua necessário.'};
 }
 if(action.type==='invest'){
  if(next.investment)return failure('Você já testou um investimento neste mês.');
  if(!Number.isSafeInteger(action.amount)||action.amount<1000||action.amount>50000)return failure('Simule entre R$ 10 e R$ 500, com até duas casas decimais.');
  if(next.cash<action.amount)return failure('Saldo insuficiente para simular esse investimento.');
  const risky=action.risky===true;const rate=risky?(next.month%2===1?-0.12:0.08):0.005;
  const profit=Math.round(action.amount*rate);next.cash+=profit;next.totalReturn+=profit;next.investment={amount:action.amount,profit,risky};record(`Resgate simulado: ${risky?'cenário de maior risco':'cenário estável'}`,profit,'return');
  return {ok:true,state:next,message:profit<0?`O cenário perdeu ${simMoney(-profit)}. O valor aplicado foi resgatado e a perda saiu do saldo. Retorno pode ser negativo.`:`Resgate simulado com ganho de ${simMoney(profit)}. Esta taxa é uma hipótese didática, sem garantia de repetição.`};
 }
 if(action.type==='next'){
  if(next.paid.length!==SIM_BILLS.length)return failure('Pague as três despesas essenciais antes de fechar o mês.');
  if(!next.eventResolved)return failure('Resolva o imprevisto antes de fechar o mês.');
  if(next.month>=120)return failure('Você chegou ao limite de 120 meses desta simulação. Explore os outros desafios.');
  next.lastReport={month:next.month,cash:next.cash,savings:next.savings,reserve:next.reserve,spent:125000+SIM_EVENTS[(next.month-1)%SIM_EVENTS.length].amount+(next.purchase==='leisure'?12000:next.purchase==='headphones'?25000:0)};
  next.monthsCompleted++;next.month++;next.salaryReceived=false;next.paid=[];next.purchase=null;next.eventResolved=false;next.worked=false;next.investment=null;
  return {ok:true,state:next,message:'Mês concluído! Seu diagnóstico está pronto e os valores guardados continuam com você.',completedMonth:next.month-1};
 }
 return failure('Ação indisponível.');
}

export function mountSimulator(container,{state,commit,toast,icon,award}){
 let feedback='';let tone='';let destroyed=false;let transferDraft={target:'savings',amount:''};let investmentDraft={amount:'',risk:'stable'};
 state.simulator=normalizeSimulator(state.simulator);commit();
 const glyph=name=>typeof icon==='function'?icon(name):'';
 const act=action=>{
  if(destroyed)return;
  const transferForm=container.querySelector('[data-sim-transfer]');if(transferForm)transferDraft=Object.fromEntries(new FormData(transferForm));
  const investmentForm=container.querySelector('[data-sim-invest]');if(investmentForm)investmentDraft=Object.fromEntries(new FormData(investmentForm));
  const active=document.activeElement;let restoreSelector=active?.id?`#${active.id}`:'';
  for(const attribute of ['data-sim-action','data-sim-bill','data-sim-purchase','data-sim-event'])if(active?.hasAttribute(attribute))restoreSelector=`[${attribute}="${active.getAttribute(attribute)}"]`;
  if(active?.name==='direction')restoreSelector=`[data-sim-transfer] [name="direction"][value="${active.value}"]`;
  const result=simulatorAction(state.simulator,action);feedback=result.message;tone=result.ok?'success':'error';
  if(result.ok){if(action.type==='transfer')transferDraft.amount='';commit(s=>{s.simulator=result.state;});if(result.completedMonth&&typeof award==='function')award(`sim-month-${result.completedMonth}`,80,25,'Mês financeiro concluído');}
  render();
  if(restoreSelector){const previous=container.querySelector(restoreSelector);const focusTarget=previous&&!previous.disabled?previous:container.querySelector('.sim-feedback');focusTarget?.focus({preventScroll:true});}
  if(!result.ok&&(action.type==='transfer'||action.type==='invest')){const input=container.querySelector(action.type==='transfer'?'#sim-transfer-amount':'#sim-invest-amount');if(input){input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby','sim-feedback');input.focus({preventScroll:true});}}
  if(typeof toast==='function')toast(result.message);
 };
 const parseAmount=value=>{const normalized=String(value).trim().replace(/\s|R\$/g,'').replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.');return /^\d+(?:\.\d{1,2})?$/.test(normalized)?Math.round(Number(normalized)*100):NaN;};
 const meter=(value,target,label)=>`<div class="sim-meter-label"><span>${label}</span><strong>${Math.min(100,Math.round(value/target*100))}%</strong></div><div class="progress-track sim-progress" role="progressbar" aria-label="${label}" aria-valuenow="${Math.min(value,target)}" aria-valuemin="0" aria-valuemax="${target}"><span style="width:${Math.min(100,value/target*100)}%"></span></div>`;
 function render(){
  const sim=state.simulator;const event=SIM_EVENTS[(sim.month-1)%SIM_EVENTS.length];const total=sim.cash+sim.savings+sim.reserve;const ready=sim.salaryReceived&&sim.paid.length===3&&sim.eventResolved;
  container.innerHTML=`<div class="sim-shell"><div class="section-header sim-heading"><div><span class="sim-eyebrow">LABORATÓRIO DE ESCOLHAS</span><h2>Sua vida financeira, na prática.</h2><p class="muted">Experimente, acompanhe as consequências e descubra o seu jeito de planejar.</p></div><span class="sim-month">${glyph('clock')} Mês ${sim.month} <span>•</span> cenário virtual</span></div>
   <div class="sim-disclaimer">${glyph('bulb')} Todos os valores são fictícios. Nenhuma ação movimenta dinheiro real.</div>
   <section class="sim-overview" aria-label="Saldos da simulação"><article class="sim-balance sim-cash"><span>Saldo disponível</span><strong data-sim-cash>${simMoney(sim.cash)}</strong><small>${sim.salaryReceived?'Salário deste mês já recebido':'Seu salário de R$ 2.000 está disponível'}</small></article><article class="sim-balance"><span>${glyph('seed')} Poupança para metas</span><strong>${simMoney(sim.savings)}</strong><small>Objetivo inicial: R$ 500</small></article><article class="sim-balance"><span>${glyph('shield')} Reserva de emergência</span><strong>${simMoney(sim.reserve)}</strong><small>Objetivo inicial: R$ 1.250</small></article><article class="sim-balance"><span>${glyph('chart')} Patrimônio virtual</span><strong>${simMoney(total)}</strong><small>Saldo + metas + reserva</small></article></section>
   <p class="sim-feedback ${tone}" id="sim-feedback" tabindex="-1" role="status" aria-live="polite">${feedback?simEscape(feedback):'Comece recebendo o salário. Depois, cubra os gastos essenciais e decida como usar o restante.'}</p>
   ${!sim.salaryReceived?`<section class="card sim-salary"><div class="sim-feature-icon">${glyph('wallet')}</div><div><h2>Um novo mês. Um novo plano.</h2><p>Receba seu salário de <strong>R$ 2.000 virtuais</strong> e organize suas prioridades.</p></div><button class="btn btn-primary" data-sim-action="salary">Receber salário ${glyph('arrow')}</button></section>`:''}
   <div class="sim-grid"><div class="sim-main"><section class="card sim-panel"><div class="sim-panel-heading"><div><span class="sim-eyebrow">01 · PRIORIDADES</span><h2>Primeiro, o essencial.</h2></div><span class="sim-count">${sim.paid.length}/3 pagas</span></div><p class="muted">R$ 1.250 do seu salário cobrem as necessidades deste mês.</p><div class="sim-bills">${SIM_BILLS.map(bill=>`<div class="sim-bill"><span class="sim-item-icon">${glyph(bill.icon)}</span><div><strong>${bill.label}</strong><small>Despesa mensal</small></div><b>${simMoney(bill.amount)}</b><button class="btn ${sim.paid.includes(bill.id)?'sim-paid':'btn-secondary'}" data-sim-bill="${bill.id}" ${!sim.salaryReceived||sim.paid.includes(bill.id)?'disabled':''}>${sim.paid.includes(bill.id)?glyph('check')+' Pago':'Pagar'}</button></div>`).join('')}</div></section>
   <section class="card sim-panel"><div class="sim-panel-heading"><div><span class="sim-eyebrow">02 · SEU FUTURO</span><h2>Separe antes de gastar.</h2></div>${glyph('seed')}</div><div class="sim-goals"><div>${meter(sim.savings,50000,'Meta de poupança')}<p>${simMoney(sim.savings)} <span class="muted">de R$ 500</span></p></div><div>${meter(sim.reserve,125000,'Meta da reserva')}<p>${simMoney(sim.reserve)} <span class="muted">de R$ 1.250</span></p></div></div><form class="sim-transfer" data-sim-transfer><div><label for="sim-target">Para onde?</label><select id="sim-target" name="target"><option value="savings">Poupança para metas</option><option value="reserve">Reserva de emergência</option></select></div><div><label for="sim-transfer-amount">Valor em reais</label><input id="sim-transfer-amount" name="amount" inputmode="decimal" placeholder="Ex.: 100,00" required maxlength="12"></div><div class="sim-transfer-actions"><button class="btn btn-primary" type="submit" name="direction" value="save" ${!sim.salaryReceived?'disabled':''}>Guardar</button><button class="btn btn-secondary" type="submit" name="direction" value="withdraw" ${!sim.salaryReceived?'disabled':''}>Resgatar</button></div></form><p class="sim-note">Guardar transfere dinheiro do saldo para uma meta. Resgatar faz o caminho de volta, sem alterar o patrimônio.</p></section>
   <section class="card sim-panel"><div class="sim-panel-heading"><div><span class="sim-eyebrow">03 · CONSUMO CONSCIENTE</span><h2>Uma compra cabe no seu mês?</h2></div>${glyph('coins')}</div><p class="muted">Você pode escolher uma compra opcional por mês. Também pode decidir esperar.</p><div class="sim-purchases"><div><span class="sim-purchase-art sim-art-leisure">${glyph('sun')}</span><h3>Passeio com amigos</h3><p>Lazer e boas memórias.</p><strong>R$ 120,00</strong><button class="btn btn-secondary" data-sim-purchase="leisure" ${!sim.salaryReceived||sim.purchase?'disabled':''}>${sim.purchase==='leisure'?'Compra realizada':'Escolher passeio'}</button></div><div><span class="sim-purchase-art sim-art-headphones">${glyph('headphones')}</span><h3>Um fone novo</h3><p>Um desejo que pode esperar.</p><strong>R$ 250,00</strong><button class="btn btn-secondary" data-sim-purchase="headphones" ${!sim.salaryReceived||sim.purchase?'disabled':''}>${sim.purchase==='headphones'?'Compra realizada':'Escolher fone'}</button></div></div></section>
   <section class="card sim-panel"><div class="sim-panel-heading"><div><span class="sim-eyebrow">04 · RISCO E RETORNO</span><h2>Teste dois cenários.</h2></div>${glyph('chart')}</div><p class="muted">Um teste por mês, de R$ 10 a R$ 500. O dinheiro aplicado é resgatado imediatamente com o resultado do cenário.</p>${sim.investment?`<div class="sim-invest-result ${sim.investment.profit<0?'sim-loss':''}">${glyph(sim.investment.profit<0?'bulb':'chart')}<div><strong>${sim.investment.profit<0?'Perda de '+simMoney(-sim.investment.profit):'Ganho de '+simMoney(sim.investment.profit)}</strong><p>Aplicação de ${simMoney(sim.investment.amount)} → resgate de ${simMoney(sim.investment.amount+sim.investment.profit)}. O resultado já está no saldo.</p></div></div>`:`<form class="sim-invest-form" data-sim-invest><div class="sim-field"><label for="sim-invest-amount">Quanto quer testar? (R$)</label><input id="sim-invest-amount" name="amount" inputmode="decimal" placeholder="Ex.: 100,00" required maxlength="10"></div><fieldset><legend>Escolha a hipótese</legend><label class="sim-risk-option"><input type="radio" name="risk" value="stable" checked><span><strong>Cenário estável</strong><small>Variação didática de +0,5%.</small></span></label><label class="sim-risk-option"><input type="radio" name="risk" value="risky"><span><strong>Cenário de maior risco</strong><small>Alterna entre −12% e +8%. Pode haver perda.</small></span></label></fieldset><button class="btn btn-primary" type="submit" ${!sim.salaryReceived?'disabled':''}>Aplicar e ver resultado ${glyph('arrow')}</button></form>`}<p class="sim-note">Taxas inventadas para aprender. Sem promessa de rendimento; impostos, taxas e inflação não são considerados. A alternância é um exercício, não uma previsão do mercado.</p></section></div>
   <aside class="sim-side"><section class="card sim-event"><span class="sim-eyebrow">IMPREVISTO DO MÊS</span><span class="sim-event-icon">${glyph(sim.eventResolved?'check':'bolt')}</span><h2>${sim.eventResolved?'Você resolveu o imprevisto!':event.title}</h2><p>${sim.eventResolved?'O gasto foi descontado e já entrou no seu histórico. Reserve espaço para o inesperado.':event.description}</p><strong class="sim-event-price">${simMoney(event.amount)}</strong><div class="sim-event-actions"><button class="btn btn-primary" data-sim-event="cash" ${!sim.salaryReceived||sim.eventResolved?'disabled':''}>${sim.eventResolved?'Despesa resolvida':'Pagar com saldo'}</button>${!sim.eventResolved?`<button class="btn btn-secondary" data-sim-event="reserve" ${!sim.salaryReceived?'disabled':''}>Usar reserva</button>`:''}</div></section><section class="card sim-panel sim-work"><span class="sim-eyebrow">UMA RENDA A MAIS</span><h3>Um trabalho extra</h3><p class="muted">No cenário, um serviço extra rende R$ 200. Disponível uma vez por mês.</p><button class="btn btn-secondary" data-sim-action="work" ${!sim.salaryReceived||sim.worked?'disabled':''}>${sim.worked?'Atividade concluída':'Fazer atividade extra · +R$ 200'}</button></section><section class="card sim-panel sim-close"><span class="sim-eyebrow">FECHAMENTO</span><h2>Como foi o seu mês?</h2><ul class="sim-checklist"><li>${glyph(sim.paid.length===3?'check':'clock')} ${sim.paid.length===3?'Despesas essenciais pagas':'Pague as três despesas essenciais'}</li><li>${glyph(sim.eventResolved?'check':'clock')} ${sim.eventResolved?'Imprevisto resolvido':'Resolva o imprevisto'}</li></ul><button class="btn btn-primary" data-sim-action="next" ${!ready?'disabled':''}>Fechar mês ${glyph('arrow')}</button><small>+80 XP e +25 moedas virtuais</small></section></aside></div>
   ${sim.lastReport?`<section class="card sim-diagnosis"><div class="sim-feature-icon">${glyph('trophy')}</div><div><span class="sim-eyebrow">DIAGNÓSTICO DO MÊS ${sim.lastReport.month}</span><h2>${sim.lastReport.reserve>=125000?'Uma base para seguir em frente.':sim.lastReport.savings>=50000?'Você deu um passo para sua meta.':'Planejamento é um aprendizado contínuo.'}</h2><p>Você cobriu ${simMoney(sim.lastReport.spent)} em gastos e terminou com ${simMoney(sim.lastReport.cash)} disponíveis. ${sim.lastReport.reserve>=125000?'Sua reserva cobre um mês de despesas essenciais deste cenário.':`Sua reserva de ${simMoney(sim.lastReport.reserve)} ainda pode crescer até os R$ 1.250 de despesas essenciais.`} ${sim.lastReport.savings>=50000?'A meta de R$ 500 de poupança foi alcançada!':'No próximo mês, experimente separar um valor para suas metas logo ao receber.'}</p></div></section>`:''}
   <section class="card sim-panel sim-history"><div class="sim-panel-heading"><div><span class="sim-eyebrow">CONSEQUÊNCIAS VISÍVEIS</span><h2>Seu dinheiro em movimento</h2></div><span class="muted">Últimos ${sim.history.length} registros</span></div>${sim.history.length?`<ul>${sim.history.map(item=>`<li><span class="sim-history-dot ${item.kind}">${glyph(item.kind==='income'?'arrow-up-right':item.kind==='expense'?'wallet':item.kind==='return'?'chart':'repeat')}</span><div><strong>${simEscape(item.label)}</strong><small>Mês ${item.month}${item.kind==='transfer'?' · transferência interna':''}</small></div><b class="${item.amount>0?'sim-positive':item.kind==='transfer'?'':'sim-negative'}">${item.amount>0?'+':''}${simMoney(item.amount)}</b></li>`).join('')}</ul>`:'<p class="sim-empty">Seu primeiro movimento começa ao receber o salário virtual.</p>'}</section></div>`;
  container.querySelectorAll('[data-sim-action]').forEach(button=>button.onclick=()=>act({type:button.dataset.simAction}));
  container.querySelectorAll('[data-sim-bill]').forEach(button=>button.onclick=()=>act({type:'bill',id:button.dataset.simBill}));
  container.querySelectorAll('[data-sim-purchase]').forEach(button=>button.onclick=()=>act({type:'purchase',id:button.dataset.simPurchase}));
  container.querySelectorAll('[data-sim-event]').forEach(button=>button.onclick=()=>act({type:'event',source:button.dataset.simEvent}));
  const transfer=container.querySelector('[data-sim-transfer]');transfer.elements.target.value=transferDraft.target;transfer.elements.amount.value=transferDraft.amount;
  transfer.onsubmit=event=>{event.preventDefault();const data=new FormData(event.currentTarget);act({type:'transfer',target:data.get('target'),amount:parseAmount(data.get('amount')),withdraw:event.submitter?.value==='withdraw'});};
  const investment=container.querySelector('[data-sim-invest]');if(investment){investment.elements.amount.value=investmentDraft.amount;investment.elements.risk.value=investmentDraft.risk;investment.onsubmit=event=>{event.preventDefault();const data=new FormData(event.currentTarget);act({type:'invest',amount:parseAmount(data.get('amount')),risky:data.get('risk')==='risky'});};}
 }
 render();return {destroy(){destroyed=true;}};
}
