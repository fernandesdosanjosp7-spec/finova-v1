import test from 'node:test';
import assert from 'node:assert/strict';
import {TRAJECTORIES,JOBS,COURSES,GOALS,AVATARS,GROCERY_BASKETS} from '../dist/life-data.js';
import {createLife,normalizeLife,lifeMetrics,creditQuote,applyLifeAction,getCurrentEvent,lifeMissions,jobEligibility,debtProjection} from '../dist/life-engine.js';

function act(state,action){const result=applyLifeAction(state,action);assert.equal(result.ok,true,result.message);return result.state;}
function closeMonth(state){
  if(!state.monthly.groceries)state=act(state,{type:'groceries',basket:state.cash>=25000?'essential':'support'});
  if(!state.event.resolved){
    const choices=getCurrentEvent(state).choices.map(item=>item.id);
    const choice=['defer','keep','later','plan','learn'].find(id=>choices.includes(id));
    state=act(state,{type:'event',choice});
  }
  return act(state,{type:'advance'});
}

test('three trajectories credit the first salary once and show different costs and opportunities',()=>{
  const starts=TRAJECTORIES.map(path=>{
    const state=createLife({name:'Ana',avatar:AVATARS[1].id,trajectory:path.id,goal:'college'});
    assert.equal(state.cash,path.initialCash+path.income-path.rent-path.utilities-path.transport);
    assert.equal(lifeMetrics(state).income,path.income);
    assert.equal(state.history.filter(item=>item.kind==='income').length,1);
    assert.equal(applyLifeAction(state,{type:'salary'}).ok,false);
    return state.cash;
  });
  assert.equal(new Set(starts).size,3);
  assert.equal(GOALS.length,6);assert.ok(AVATARS.length>=4);
});

test('Price quotes reconcile every cent, principal amortization, total interest and final installment',()=>{
  for(const principal of [10000,100001,500000])for(const rate of [0,100,150,200])for(const months of [3,6,12]){
    const quote=creditQuote(principal,rate,months);
    assert.equal(quote.schedule.reduce((sum,p)=>sum+p.principal,0),principal);
    assert.equal(quote.schedule.reduce((sum,p)=>sum+p.interest,0),quote.interest);
    assert.equal(quote.schedule.reduce((sum,p)=>sum+p.payment,0),quote.total);
    assert.equal(quote.total,principal+quote.interest);
    assert.equal(quote.schedule.at(-1).balance,0);
    assert.ok(quote.schedule.every(p=>Number.isSafeInteger(p.payment)&&p.balance>=0));
  }
  assert.equal(creditQuote(100000,200,3).total,104027);
  for(const input of [[0,100,3],[10000,-1,3],[10000,100,0],[100.5,100,3],[10000,100.5,3]])assert.equal(creditQuote(...input),null);
});

test('ordinary spending cannot create credit; explicit loan leaves net worth unchanged',()=>{
  const initial=createLife({trajectory:'apprentice'}),snapshot=JSON.stringify(initial),worth=lifeMetrics(initial).netWorth;
  const bad=applyLifeAction(initial,{type:'buy',product:'laptop',payment:'cash'});
  assert.equal(bad.ok,false);assert.equal(JSON.stringify(initial),snapshot);assert.equal(bad.state.debts.length,0);
  assert.equal(applyLifeAction(initial,{type:'loan',principal:100000,rateBps:200,months:3}).ok,false);
  const loan=act(initial,{type:'loan',principal:100000,rateBps:200,months:3,confirmed:true});
  assert.equal(loan.cash,initial.cash+100000);
  assert.equal(lifeMetrics(loan).netWorth,worth);
  assert.equal(lifeMetrics(loan).debtPrincipal,100000);
  assert.equal(lifeMetrics(loan).debtTotal,104027);
  assert.equal(loan.stats.income,initial.stats.income);
});

test('paid historical contracts never erase a newer active debt when restoring or acting',()=>{
  const initial=createLife({trajectory:'apprentice'});
  initial.debts=Array.from({length:20},(_,i)=>({id:`paid-${i}`,label:'Quitado',balance:0,rateBps:100,months:3,remaining:0,payment:3400,openedMonth:1,nextDue:2,overdue:0}));
  let state=act(initial,{type:'loan',principal:10000,rateBps:100,months:3,confirmed:true});
  assert.equal(lifeMetrics(state).debtPrincipal,10000);
  const worth=lifeMetrics(state).netWorth;
  state=act(state,{type:'compareCredit',principal:10000,months:3});
  assert.equal(lifeMetrics(state).debtPrincipal,10000);assert.equal(lifeMetrics(state).netWorth,worth);
  assert.equal(state.debts.length,1);
  const restored=normalizeLife({...state,debts:[...initial.debts,...state.debts]});
  assert.equal(lifeMetrics(restored).debtPrincipal,10000);
});

test('future debt cost uses actual remaining payments after extra amortization, not a new Price contract',()=>{
  let state=createLife({trajectory:'apprentice'});
  state=act(state,{type:'loan',principal:100000,rateBps:200,months:6,confirmed:true});
  state.event={id:'event-1',kind:'debt',resolved:false,choice:null,amount:0,job:'support',course:'finance'};
  state=act(state,{type:'event',choice:'amortize'});
  const debt=state.debts[0],projection=debtProjection(debt);
  assert.equal(debt.balance,90000);
  assert.equal(projection.schedule[0].payment,debt.payment);
  assert.notEqual(projection.total,creditQuote(debt.balance,200,6).total);
  assert.equal(lifeMetrics(state).debtTotal,projection.total);
  const beforeInterest=state.stats.interest;
  while(state.debts[0]?.balance)state=closeMonth(state);
  assert.equal(state.stats.interest-beforeInterest,projection.interest);
});

test('three monthly loan payments charge exactly the quoted interest and amortize principal without duplicate salaries',()=>{
  let state=createLife({trajectory:'apprentice'});
  state=act(state,{type:'loan',principal:100000,rateBps:200,months:3,confirmed:true});
  state=act(state,{type:'groceries',basket:'essential'});state=act(state,{type:'event',choice:'cash'});
  state=act(state,{type:'advance'});
  assert.equal(state.cash,225325);assert.equal(state.debts[0].balance,67325);
  assert.equal(lifeMetrics(state).netWorth,158000);
  assert.equal(applyLifeAction(state,{type:'advance'}).ok,false);
  state=closeMonth(state);state=closeMonth(state);
  assert.equal(state.debts[0].balance,0);assert.equal(state.debts[0].remaining,0);
  assert.equal(state.stats.interest,4027);
  assert.equal(state.history.filter(item=>item.kind==='income'&&item.label.startsWith('Renda:')).length,4);
  assert.equal(lifeMetrics(state).netWorth,305973);
});

test('reserve and goal transfers preserve wealth and resgates are reversible',()=>{
  let state=createLife({trajectory:'worker'});const worth=lifeMetrics(state).netWorth;
  state=act(state,{type:'transfer',target:'reserve',direction:'save',amount:50000});
  state=act(state,{type:'transfer',target:'goal',direction:'save',amount:30000});
  assert.equal(lifeMetrics(state).netWorth,worth);
  assert.equal(applyLifeAction(state,{type:'transfer',target:'goal',direction:'withdraw',amount:30001}).ok,false);
  assert.equal(applyLifeAction(state,{type:'transfer',target:'reserve',direction:'save',amount:0.5}).ok,false);
  state=act(state,{type:'transfer',target:'goal',direction:'withdraw',amount:30000});
  state=act(state,{type:'transfer',target:'reserve',direction:'withdraw',amount:50000});
  assert.equal(state.cash,worth);
});

test('investments are allocated once, lose value in the risky scenario and redeem at current value',()=>{
  let state=createLife({trajectory:'worker'});const worth=lifeMetrics(state).netWorth;
  state=act(state,{type:'invest',fund:'risky',amount:50000});
  state=act(state,{type:'invest',fund:'stable',amount:20000});
  assert.equal(lifeMetrics(state).netWorth,worth);
  assert.equal(lifeMetrics(state).investments,70000);
  state=closeMonth(state);
  assert.equal(state.investments.find(p=>p.fund==='risky').value,46000);
  assert.equal(state.investments.find(p=>p.fund==='stable').value,20100);
  assert.equal(state.stats.investmentReturn,-3900);
  const before=lifeMetrics(state).netWorth,cash=state.cash;
  state=act(state,{type:'redeem',investment:'risky'});
  assert.equal(state.cash,cash+46000);assert.equal(lifeMetrics(state).netWorth,before);
  assert.equal(applyLifeAction(state,{type:'redeem',investment:'risky'}).ok,false);
});

test('cash and installment purchases apply the same initial asset depreciation and financed purchases require consent',()=>{
  const initial=createLife({trajectory:'worker'}),worth=lifeMetrics(initial).netWorth;
  assert.equal(applyLifeAction(initial,{type:'buy',product:'phone',payment:'installment'}).ok,false);
  const cash=act(initial,{type:'buy',product:'phone',payment:'cash'});
  const financed=act(initial,{type:'buy',product:'phone',payment:'installment',confirmed:true});
  assert.equal(lifeMetrics(cash).netWorth,worth-40000);
  assert.equal(lifeMetrics(financed).netWorth,lifeMetrics(cash).netWorth);
  assert.equal(financed.cash,initial.cash);assert.equal(financed.debts[0].balance,120000);
  assert.equal(applyLifeAction(financed,{type:'buy',product:'phone',payment:'installment',confirmed:true}).ok,false);
});

test('deferred repair is a visible liability now and collected once next month',()=>{
  let state=createLife({trajectory:'apprentice'});
  state=act(state,{type:'groceries',basket:'essential'});const before=lifeMetrics(state).netWorth;
  state=act(state,{type:'event',choice:'defer'});
  assert.equal(state.pendingExpenses[0].amount,45000);assert.equal(state.pendingExpenses[0].dueMonth,2);
  assert.equal(lifeMetrics(state).netWorth,before-45000);
  assert.equal(applyLifeAction(state,{type:'event',choice:'defer'}).ok,false);
  state=act(state,{type:'advance'});
  assert.equal(state.pendingExpenses.length,0);assert.equal(state.cash,160000);
  state=closeMonth(state);
  assert.equal(state.cash,235000);
  assert.equal(state.history.filter(item=>item.label==='Conserto adiado no mês anterior').length,1);
});

test('poor cashflow records household arrears without an implicit loan and provides a route back',()=>{
  let state=createLife({trajectory:'freelancer'});
  state=act(state,{type:'applyJob',job:'assistant'});
  state=act(state,{type:'transfer',target:'goal',direction:'save',amount:state.cash});
  state=act(state,{type:'groceries',basket:'support'});
  state=act(state,{type:'event',choice:'defer'});
  state=act(state,{type:'advance'});
  assert.equal(state.cash,0);assert.equal(state.debts.length,0);assert.equal(lifeMetrics(state).arrears,14000);
  const worth=lifeMetrics(state).netWorth;
  state=act(state,{type:'work'});assert.equal(state.cash,20000);
  state=act(state,{type:'payArrears',amount:14000});
  assert.equal(state.cash,6000);assert.equal(lifeMetrics(state).arrears,0);
  assert.equal(lifeMetrics(state).netWorth,worth+20000);
  assert.equal(applyLifeAction(state,{type:'work'}).ok,false);
});

test('course duration and job requirements are explicit and qualification alone does not raise salary',()=>{
  let state=createLife({trajectory:'apprentice'});
  const before=state.cash;
  state=act(state,{type:'enroll',course:'finance'});
  assert.equal(state.cash,before-COURSES[0].cost);assert.equal(state.courses[0].remaining,2);
  assert.equal(jobEligibility(state,'analyst').eligible,false);
  state=closeMonth(state);assert.equal(state.courses[0].remaining,1);assert.equal(state.skills.includes('finance'),false);
  state=closeMonth(state);assert.equal(state.courses[0].remaining,0);assert.equal(state.skills.includes('finance'),true);
  assert.equal(lifeMetrics(state).income,160000);assert.equal(state.job,'assistant');
  const cash=state.cash;state=act(state,{type:'applyJob',job:'analyst'});
  assert.equal(state.cash,cash);assert.equal(lifeMetrics(state).income,340000);
  const salaryCount=state.history.filter(item=>item.kind==='income').length;
  state=closeMonth(state);
  assert.equal(state.history.filter(item=>item.kind==='income').length,salaryCount+1);
  assert.equal(state.monthly.income,340000);
  assert.equal(state.history[0].month,state.month);
});

test('a course already in progress is not offered as a new monthly opportunity',()=>{
  let state=closeMonth(createLife({trajectory:'apprentice'}));
  assert.equal(state.month,2);
  state=act(state,{type:'enroll',course:'finance'});
  state=closeMonth(state);
  assert.equal(state.month,3);assert.equal(state.courses[0].remaining,1);
  assert.equal(state.skills.includes('finance'),false);
  assert.notEqual(getCurrentEvent(state).kind,'course');
  assert.ok(getCurrentEvent(state).choices.some(choice=>['defer','keep','later','plan','learn'].includes(choice.id)));
});

test('missions are based on activity, survive use of reserves and produce stable reward IDs',()=>{
  let state=createLife({trajectory:'apprentice'});
  let result=applyLifeAction(state,{type:'budget',leisure:10000,saving:20000});state=result.state;
  assert.ok(result.rewards.some(item=>item.id==='life-mission-budget'));
  result=applyLifeAction(state,{type:'budget',leisure:15000,saving:10000});state=result.state;
  assert.equal(result.rewards.some(item=>item.id==='life-mission-budget'),false);
  state=act(state,{type:'transfer',target:'reserve',direction:'save',amount:85000});
  assert.equal(lifeMissions(state).find(m=>m.id==='reserve').complete,true);
  state=act(state,{type:'event',choice:'reserve'});
  assert.equal(state.reserve,40000);assert.equal(lifeMissions(state).find(m=>m.id==='reserve').complete,true);
  const before=lifeMetrics(state).netWorth;
  result=applyLifeAction(state,{type:'compound',answer:12000});assert.equal(result.ok,false);
  result=applyLifeAction(state,{type:'compound',answer:12100});state=result.state;
  assert.ok(result.rewards.some(r=>r.id==='life-mission-compound'));
  assert.equal(lifeMetrics(state).netWorth,before);
  assert.equal(applyLifeAction(state,{type:'compound',answer:12100}).rewards.length,0);
});

test('six months of decisions release the long-term planning mission with month and year transitions',()=>{
  let state=createLife({trajectory:'apprentice'});
  for(let i=0;i<6;i++)state=closeMonth(state);
  assert.equal(state.month,7);assert.equal(state.summaries.length,6);
  assert.equal(lifeMissions(state).find(m=>m.id==='six-months').complete,true);
  assert.ok(state.completedMissions.includes('six-months'));
  for(let i=0;i<6;i++)state=closeMonth(state);
  assert.equal(state.month,13);assert.equal(state.year,2027);assert.equal(lifeMetrics(state).calendarMonth,1);
});

test('saved state is normalized before mission checks and valid journeys round-trip without changed balances',()=>{
  assert.equal(normalizeLife(null),null);assert.equal(normalizeLife([]),null);assert.equal(normalizeLife({}),null);
  let state=createLife({trajectory:'worker'});
  state=act(state,{type:'loan',principal:100000,rateBps:100,months:6,confirmed:true});
  state=act(state,{type:'invest',fund:'risky',amount:50000});state=closeMonth(state);
  assert.deepEqual(normalizeLife(JSON.parse(JSON.stringify(state))),state);
  const bad=normalizeLife({...state,cash:'10000',reserve:100000.1,goalSaved:-1,debts:[null,{},...state.debts],investments:[{id:'bad',fund:'stable',principal:Infinity,value:NaN}],history:[{},null],completedMissions:['__proto__','unknown'],year:9999});
  assert.equal(bad.cash,0);assert.equal(bad.reserve,0);assert.equal(bad.goalSaved,0);assert.equal(bad.year,2026);
  assert.equal(bad.debts.length,1);assert.equal(bad.investments[0].value,0);
  assert.deepEqual(bad.completedMissions,[]);
});

test('goals use funded resources and asset goals do not generate income or duplicate ownership',()=>{
  let state=createLife({trajectory:'worker',goal:'motorcycle'});
  assert.equal(applyLifeAction(state,{type:'buyGoal'}).ok,false);
  for(let month=0;month<5;month++)state=closeMonth(state);
  state=act(state,{type:'transfer',target:'goal',direction:'save',amount:600000});
  const before=lifeMetrics(state).netWorth,income=lifeMetrics(state).income;
  state=act(state,{type:'buyGoal'});
  assert.equal(state.goalAchieved,true);assert.equal(state.goalSaved,0);assert.equal(lifeMetrics(state).assets,600000);
  assert.equal(lifeMetrics(state).netWorth,before);assert.equal(lifeMetrics(state).income,income);
  assert.equal(applyLifeAction(state,{type:'buyGoal'}).ok,false);
});

test('accounting identity remains exact across twelve months of credit, assets, allocations, career and delayed expenses',()=>{
  let state=createLife({trajectory:'worker',goal:'motorcycle'});
  const reconcile=()=>{
    const assets=state.assets.reduce((sum,item)=>sum+item.value,0);
    const pending=state.pendingExpenses.reduce((sum,item)=>sum+item.amount,0);
    const expected=state.stats.initialCapital+state.stats.income-state.stats.expenses-state.stats.interest+state.stats.investmentReturn+assets-pending;
    assert.equal(lifeMetrics(state).netWorth,expected,`Accounting in month ${state.month}`);
  };
  const run=action=>{const old=JSON.stringify(state),result=applyLifeAction(state,action);assert.equal(JSON.stringify(state),old,'Pure engine preserves previous state');if(result.ok)state=result.state;reconcile();};
  run({type:'loan',principal:150000,months:6,rateBps:200,confirmed:true});
  run({type:'invest',fund:'stable',amount:50000});run({type:'invest',fund:'risky',amount:30000});
  run({type:'enroll',course:'finance'});run({type:'buy',product:'headphones',payment:'cash'});
  run({type:'buy',product:'phone',payment:'installment',confirmed:true});
  for(let month=1;month<=12;month++){
    run({type:'budget',leisure:10000,saving:20000});
    run({type:'work'});
    if(state.cash>60000)run({type:'transfer',target:'reserve',direction:'save',amount:15000});
    if(state.month>=3&&state.job!=='analyst')run({type:'applyJob',job:'analyst'});
    if(state.month===7)run({type:'redeem',investment:'risky'});
    const next=closeMonth(state);state=next;reconcile();
  }
  assert.equal(state.month,13);assert.equal(state.year,2027);
});
