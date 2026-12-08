import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,normalizeState,totals,addAward,streakDays,dailyActivities,escapeHTML} from '../dist/platform-store.js';

test('new learners have independent state, no invented progress and level one',()=>{
  const first=emptyState(),second=emptyState();
  first.learning.lessons.push('steps:0');
  assert.deepEqual(second.learning.lessons,[]);
  assert.deepEqual(totals(second),{xp:0,coins:0,level:1,levelProgress:0});
  assert.equal(second.simulator,null);
});

test('invalid saved top-level shapes safely restore a new learner',()=>{
  for(const raw of [null,undefined,[],42,'saved',false])assert.deepEqual(normalizeState(raw),emptyState());
});

test('restore normalizes simulator cents before mission criteria can be evaluated',()=>{
  const state=normalizeState({simulator:{savings:'50000',reserve:125000.5,cash:-1,monthsCompleted:99,month:1}});
  assert.equal(state.simulator.savings,0);
  assert.equal(state.simulator.reserve,0);
  assert.equal(state.simulator.cash,0);
  assert.equal(state.simulator.monthsCompleted,0);
  const valid=normalizeState({simulator:{savings:50000,reserve:125000,cash:500,month:3}});
  assert.equal(valid.simulator.savings,50000);
  assert.equal(valid.simulator.reserve,125000);
  assert.equal(valid.simulator.monthsCompleted,2);
});

test('saved learning arrays are deduplicated and malformed values are discarded',()=>{
  const saved=normalizeState({
    profile:{name:'  Estudante com um nome muito comprido para exibição  ',goal:12},
    learning:{lessons:['steps:0','steps:0',null,{},'x'.repeat(101)],exercises:'bad',answers:['q1','q1','q2'],quizResults:{
      steps:{score:3,total:4,completedAt:'2026-10-29T12:00:00Z'},
      negative:{score:-1,total:4},over:{score:5,total:4},fraction:{score:3.5,total:4},wrongTotal:{score:3,total:5},
    }},
    practiceDays:['2026-10-29','bad','2026-10-29','2026-10-28',null],
  });
  assert.equal(saved.profile.name.length,32);
  assert.equal(saved.profile.name.startsWith('Estudante'),true);
  assert.equal(saved.profile.goal,3);
  assert.deepEqual(saved.learning.lessons,['steps:0']);
  assert.deepEqual(saved.learning.exercises,[]);
  assert.deepEqual(saved.learning.answers,['q1','q2']);
  assert.deepEqual(Object.keys(saved.learning.quizResults),['steps']);
  assert.deepEqual(saved.practiceDays,['2026-10-28','2026-10-29']);
});

test('reward IDs prevent XP and virtual coins from being earned twice',()=>{
  const state=emptyState(),date=new Date(2026,9,29,12);
  assert.equal(addAward(state,'lesson-steps-0',15,5,'Dinheiro no dia a dia',date),true);
  assert.equal(addAward(state,'lesson-steps-0',1500,500,'Replay',date),false);
  assert.deepEqual(totals(state),{xp:15,coins:5,level:1,levelProgress:15});
  assert.equal(state.awards['lesson-steps-0'].label,'Dinheiro no dia a dia');
  assert.equal(state.practiceDays.length,1);
  assert.equal(addAward(state,'exercise-steps',25,10,'Necessidades e desejos',date),true);
  assert.equal(state.practiceDays.length,1);
});

test('level progress crosses each 250 XP boundary and preserves total coins',()=>{
  const state=emptyState();
  addAward(state,'a',249,10,'A');
  assert.deepEqual(totals(state),{xp:249,coins:10,level:1,levelProgress:249});
  addAward(state,'b',1,2,'B');
  assert.deepEqual(totals(state),{xp:250,coins:12,level:2,levelProgress:0});
  addAward(state,'c',375,8,'C');
  assert.deepEqual(totals(state),{xp:625,coins:20,level:3,levelProgress:125});
});

test('malformed reward amounts cannot reduce totals or introduce NaN',()=>{
  const saved=normalizeState({awards:{
    invalid:{xp:-20,coins:'50',label:'Inválido'},
    infinite:{xp:Infinity,coins:NaN,label:'Inválido'},
    fractional:{xp:1.5,coins:0.3,label:'Inválido'},
    huge:{xp:1000001,coins:1000001,label:'Inválido'},
    valid:{xp:40,coins:15,label:'História concluída'},
    badLabel:{xp:100,coins:20,label:{}},
  }});
  assert.deepEqual(totals(saved),{xp:40,coins:15,level:1,levelProgress:40});
  assert.equal(Object.hasOwn(saved.awards,'badLabel'),false);
});

test('prototype-shaped reward IDs cannot mutate state maps',()=>{
  const state=emptyState(),prototype=Object.getPrototypeOf(state.awards);
  const accepted=addAward(state,'__proto__',15,5,'Injected key');
  assert.equal(Object.getPrototypeOf(state.awards),prototype);
  assert.ok(!accepted||Object.hasOwn(state.awards,'__proto__'));
  const raw=JSON.parse('{"awards":{"__proto__":{"xp":10,"coins":1,"label":"Injected"}}}');
  const restored=normalizeState(raw);
  assert.equal(Object.hasOwn(Object.getPrototypeOf(restored.awards)||{},'xp'),false);
});

test('practice streak handles month boundaries, yesterday and interrupted practice',()=>{
  const state=emptyState();state.practiceDays=['2026-09-29','2026-09-30','2026-10-01'];
  assert.equal(streakDays(state,new Date(2026,9,1,20)),3);
  assert.equal(streakDays(state,new Date(2026,9,2,10)),3);
  assert.equal(streakDays(state,new Date(2026,9,3,10)),0);
  state.practiceDays=['2026-10-29','2026-10-27'];
  assert.equal(streakDays(state,new Date(2026,9,29,12)),1);
});

test('daily goal counts activities once and excludes mission and migration bonuses',()=>{
  const state=emptyState(),date=new Date(2026,9,29,12);
  addAward(state,'lesson-steps-0',15,5,'Lição',date);
  addAward(state,'quiz-first',10,3,'Questão',date);
  addAward(state,'mission-first',50,10,'Missão',date);
  addAward(state,'legacy-question',10,3,'Progresso anterior',date);
  addAward(state,'yesterday',15,5,'Lição de ontem',new Date(2026,9,28,12));
  assert.equal(dailyActivities(state,date),2);
  assert.equal(dailyActivities(state,new Date(2026,9,30,12)),0);
});

test('saved names and chat input can be rendered as safe text',()=>{
  assert.equal(escapeHTML('<img src=x onerror="alert(1)">&\''),'&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;');
  assert.equal(escapeHTML(null),'');
  assert.equal(escapeHTML(123),'123');
});
