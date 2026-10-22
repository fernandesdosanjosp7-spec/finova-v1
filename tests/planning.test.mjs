import test from 'node:test';
import assert from 'node:assert/strict';
import {planBudget,simulateGrowth,moneyInput} from '../dist/planning.js';

test('plano divide a renda sem contar a reserva duas vezes',()=>{
 const p=planBudget({income:3000,essentials:1500,percent:20,months:6,saved:1000});
 assert.equal(p.saving,600);assert.equal(p.spending,900);
 assert.equal(p.essentials+p.saving+p.spending,p.income);
 assert.equal(p.target,9000);assert.equal(p.remaining,8000);assert.equal(p.monthsToGoal,14);
 assert.equal(p.reserveContribution,600);
});
test('aporte não usa dinheiro que falta no orçamento',()=>{
 const p=planBudget({income:1000,essentials:900,percent:20,months:6,saved:0});
 assert.equal(p.targetSaving,200);assert.equal(p.saving,100);assert.equal(p.spending,0);assert.equal(p.goalShortfall,100);
 const d=planBudget({income:1000,essentials:1500,percent:20,months:6,saved:0});
 assert.equal(d.deficit,500);assert.equal(d.saving,0);assert.equal(d.spending,0);assert.equal(d.monthsToGoal,null);
});
test('reserva completa e orçamento zerado não produzem infinito',()=>{
 const p=planBudget({income:3000,essentials:1500,percent:20,months:6,saved:10000});
 assert.equal(p.remaining,0);assert.equal(p.monthsToGoal,0);assert.equal(p.progress,100);assert.equal(p.reserveContribution,0);
 const empty=planBudget({});assert.equal(empty.target,0);assert.equal(empty.monthsToGoal,null);
});
test('simulação sem juros corresponde à soma dos aportes',()=>{
 const s=simulateGrowth({initial:500,monthly:100,months:12,annual:0});
 assert.equal(s.total,1700);assert.equal(s.deposited,1700);assert.equal(s.result,0);
});
test('taxa anual efetiva corresponde a doze meses e admite perdas',()=>{
 assert.equal(simulateGrowth({initial:1000,monthly:0,months:12,annual:12}).total,1120);
 const loss=simulateGrowth({initial:1000,monthly:0,months:12,annual:-10});
 assert.equal(loss.total,900);assert.equal(loss.result,-100);
});
test('o aporte do fim do mês não recebe juros antecipados',()=>{
 const s=simulateGrowth({initial:0,monthly:100,months:1,annual:30});
 assert.equal(s.total,100);assert.equal(s.result,0);assert.equal(s.points.length,2);
});
test('valor em reais aceita vírgula e rejeita texto inválido',()=>{
 assert.equal(moneyInput('R$ 1.234,56'),1234.56);assert.equal(moneyInput('100,00'),100);
 assert.ok(Number.isNaN(moneyInput('abc')));assert.ok(Number.isNaN(moneyInput('-100')));
});
