import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEntry,parseCSV,entriesToCSV,calculateTotals} from '../dist/finance.js';
import {categoryTotals,financeMilestones,normalizeHabits,financeGuidance} from '../dist/finance-guide.js';
const entry=(overrides={})=>normalizeEntry({id:'one',date:'2026-12-08',description:'Teste',amount:1,type:'expense',group:'essential',category:'Alimentação',...overrides});
test('legacy and everyday categories survive storage and CSV round trips',()=>{
 const rows=[entry(),entry({id:'two',type:'income',category:'Mesada',group:'income'}),entry({id:'three',category:'Supermercado'}),entry({id:'four',category:'Saúde'})];
 assert.deepEqual(rows.map(e=>e.category),['Alimentação','Mesada','Supermercado','Saúde']);
 const restored=parseCSV(entriesToCSV(rows));assert.equal(restored.rejected,0);assert.deepEqual(restored.entries.map(e=>e.category),rows.map(e=>e.category));
 assert.equal(calculateTotals(rows).balance,-2);
});
test('category chart sums in cents and never counts income as spending',()=>{
 const rows=[entry({amount:0.1}),entry({amount:0.2}),entry({category:'Saúde',amount:1}),entry({type:'income',group:'income',category:'Mesada',amount:20})];
 assert.deepEqual(categoryTotals(rows),[{category:'Saúde',amount:1},{category:'Alimentação',amount:0.3}]);
});
test('organization milestones depend on habits rather than wealth',()=>{
 const habits=normalizeHabits({days:['2020-01-01','2020-01-02','2020-01-03'],goal:{name:'Curso',target:1,saved:0}});
 const rows=[entry(),entry({id:'two'}),entry({id:'three'})];
 const small=financeMilestones(rows,habits),large=financeMilestones(rows.map(e=>({...e,amount:100000})),habits);
 assert.ok(small.every(m=>m.done));assert.deepEqual(small,large);
 assert.equal(financeMilestones([entry({category:'Outros gastos'}),entry({category:'Outras despesas'})],habits)[1].done,false);
});
test('metadata removes invalid dates and goals without touching ledger entries',()=>{
 assert.deepEqual(normalizeHabits({days:['2020-02-30','2020-01-01','2020-01-01','invalid'],goal:{name:'x',target:-1,saved:0}}),{days:['2020-01-01'],goal:null});
 assert.equal(normalizeHabits({goal:{name:' Curso ',target:100,saved:20}}).goal.name,'Curso');
});
test('guidance distinguishes empty months, missing income and a negative balance',()=>{
 assert.match(financeGuidance([]),/Comece/);assert.match(financeGuidance([entry()]),/também recebeu/);
 assert.match(financeGuidance([entry({amount:3}),entry({type:'income',group:'income',amount:1})]),/passam/);
});
