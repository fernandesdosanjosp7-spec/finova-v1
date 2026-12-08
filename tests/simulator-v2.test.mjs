import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulator,normalizeSimulator,simulatorAction} from '../dist/simulator.js';
const apply=(state,action)=>{const result=simulatorAction(state,action);assert.equal(result.ok,true,result.message);return result.state;};
test('salary and each essential bill can only be processed once per month',()=>{
 let state=apply(createSimulator(),{type:'salary'});assert.equal(state.cash,200000);assert.equal(simulatorAction(state,{type:'salary'}).ok,false);
 state=apply(state,{type:'bill',id:'rent'});assert.equal(state.cash,130000);assert.equal(simulatorAction(state,{type:'bill',id:'rent'}).ok,false);assert.deepEqual(state.paid,['rent']);
});
test('transfers conserve wealth, reject insufficient funds and resgate is reversible',()=>{
 let state=apply(createSimulator(),{type:'salary'});state=apply(state,{type:'transfer',target:'savings',amount:50000});assert.equal(state.cash,150000);assert.equal(state.savings,50000);assert.equal(state.totalSpent,0);
 assert.equal(simulatorAction(state,{type:'transfer',target:'reserve',amount:150001}).ok,false);assert.equal(simulatorAction(state,{type:'transfer',target:'savings',amount:-1}).ok,false);assert.equal(simulatorAction(state,{type:'transfer',target:'savings',amount:1.5}).ok,false);
 state=apply(state,{type:'transfer',target:'savings',amount:50000,withdraw:true});assert.equal(state.cash,200000);assert.equal(state.savings,0);
});
test('a risky loss is deducted exactly once, capital is not duplicated',()=>{
 let state=apply(createSimulator(),{type:'salary'});state=apply(state,{type:'invest',amount:50000,risky:true});assert.equal(state.cash,194000);assert.equal(state.investment.profit,-6000);assert.equal(state.totalReturn,-6000);
 assert.equal(simulatorAction(state,{type:'invest',amount:50000,risky:false}).ok,false);assert.equal(simulatorAction(state,{type:'invest',amount:50001,risky:false}).ok,false);
});
test('month closure requires bills and event, preserves wealth and rewards only the closed month',()=>{
 let state=apply(createSimulator(),{type:'salary'});assert.equal(simulatorAction(state,{type:'next'}).ok,false);
 for(const id of ['rent','food','transport'])state=apply(state,{type:'bill',id});assert.equal(state.cash,75000);assert.equal(simulatorAction(state,{type:'next'}).ok,false);
 state=apply(state,{type:'transfer',target:'reserve',amount:20000});state=apply(state,{type:'event',source:'reserve'});assert.equal(state.reserve,2000);assert.equal(state.totalSpent,143000);assert.equal(simulatorAction(state,{type:'event',source:'cash'}).ok,false);
 const result=simulatorAction(state,{type:'next'});assert.equal(result.ok,true);assert.equal(result.completedMonth,1);state=result.state;assert.equal(state.month,2);assert.equal(state.monthsCompleted,1);assert.equal(state.salaryReceived,false);assert.equal(state.cash,55000);assert.equal(state.reserve,2000);assert.equal(state.lastReport.spent,143000);assert.equal(simulatorAction(state,{type:'next'}).ok,false);
 state=apply(state,{type:'salary'});assert.equal(state.cash,255000);assert.equal(state.totalIncome,400000);assert.deepEqual(state.paid,[]);
});
test('current scenario cannot trap a user who spent on the optional purchase and investment',()=>{
 let state=apply(createSimulator(),{type:'salary'});state=apply(state,{type:'purchase',id:'headphones'});state=apply(state,{type:'invest',amount:50000,risky:true});state=apply(state,{type:'transfer',target:'savings',amount:state.cash});
 assert.equal(simulatorAction(state,{type:'bill',id:'rent'}).ok,false);state=apply(state,{type:'transfer',target:'savings',amount:state.savings,withdraw:true});for(const id of ['rent','food','transport'])state=apply(state,{type:'bill',id});state=apply(state,{type:'event',source:'cash'});assert.equal(simulatorAction(state,{type:'next'}).ok,true);
});
test('normalization strips malformed persisted balances, bills and history',()=>{
 const state=normalizeSimulator({cash:-10,month:NaN,reserve:Infinity,paid:['rent','rent','oops'],history:[{label:'test',amount:4,month:1},null]});assert.equal(state.cash,0);assert.equal(state.reserve,0);assert.equal(state.month,1);assert.deepEqual(state.paid,['rent']);assert.equal(state.history.length,1);
 assert.deepEqual(normalizeSimulator([]),createSimulator());assert.equal(normalizeSimulator({month:2,monthsCompleted:50}).monthsCompleted,1);assert.equal(normalizeSimulator({investment:{amount:50000,profit:-70000}}).investment,null);
});
test('all operations conserve the accounting identity, including two months and gains/losses',()=>{
 let state=createSimulator();const verify=()=>assert.equal(state.cash+state.savings+state.reserve,state.totalIncome+state.totalReturn-state.totalSpent);
 for(let month=1;month<=2;month++){
  state=apply(state,{type:'salary'});verify();state=apply(state,{type:'work'});verify();state=apply(state,{type:'invest',amount:33333,risky:true});verify();
  for(const id of ['rent','food','transport']){state=apply(state,{type:'bill',id});verify();}
  state=apply(state,{type:'purchase',id:'leisure'});verify();state=apply(state,{type:'transfer',target:'reserve',amount:25000});verify();state=apply(state,{type:'event',source:'reserve'});verify();
  state=apply(state,{type:'transfer',target:'savings',amount:10000});verify();state=apply(state,{type:'next'});verify();
 }
 assert.equal(state.monthsCompleted,2);assert.equal(state.totalIncome,440000);assert.equal(state.totalReturn,-1333);
});
