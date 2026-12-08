import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,normalizeState,totals,addAward} from '../dist/platform-store.js';
import {createLife,normalizeLife,lifeMetrics} from '../dist/life-engine.js';

const newJourney=()=>createLife({name:'Joana',avatar:'maya',trajectory:'apprentice',goal:'motorcycle'});

test('adding Life preserves an existing student, lessons, rewards and guided simulator',()=>{
  const previous=emptyState();
  previous.profile={name:'Pedro',goal:5};
  previous.learning.lessons=['steps:0','steps:1'];
  previous.learning.exercises=['steps'];
  previous.simulator={month:2,cash:35000,savings:50000,reserve:10000};
  addAward(previous,'answer-steps-1',10,3,'Quiz anterior',new Date('2026-10-29T12:00:00Z'));
  const baseline=normalizeState(previous);
  previous.life=newJourney();
  const restored=normalizeState(JSON.parse(JSON.stringify(previous)));
  assert.deepEqual(restored.profile,baseline.profile);
  assert.deepEqual(restored.learning,baseline.learning);
  assert.deepEqual(restored.simulator,baseline.simulator);
  assert.deepEqual(restored.awards,baseline.awards);
  assert.deepEqual(restored.life,normalizeLife(previous.life));
});

test('a JSON backup round trip preserves the complete Life balance and career state',()=>{
  const platform=emptyState();platform.life=newJourney();
  const before=lifeMetrics(platform.life);
  const backup=JSON.parse(JSON.stringify({format:'finova-backup',version:2,state:platform}));
  const restored=normalizeState(backup.state);
  assert.deepEqual(restored.life,normalizeLife(platform.life));
  assert.deepEqual(lifeMetrics(restored.life),before);
});

test('restored Life is normalized before platform missions or indicators can inspect it',()=>{
  const corrupt=newJourney();
  corrupt.cash='999999';corrupt.reserve=125000.5;corrupt.goalSaved=-500;
  const restored=normalizeState({life:corrupt});
  assert.deepEqual(restored.life,normalizeLife(corrupt));
  assert.equal(restored.life.cash,0);
  assert.equal(restored.life.reserve,0);
  assert.equal(restored.life.goalSaved,0);
});

test('education rewards stay independent of cash, debt, reserve and net worth',()=>{
  const platform=emptyState();platform.life=newJourney();
  const finances=lifeMetrics(platform.life);
  assert.equal(addAward(platform,'life-mission-test',80,20,'Aprendizado Life'),true);
  assert.equal(addAward(platform,'life-mission-test',80,20,'Aprendizado Life'),false);
  assert.deepEqual(lifeMetrics(platform.life),finances);
  assert.deepEqual(totals(platform),{xp:80,coins:20,level:1,levelProgress:80});
  platform.life.cash+=50000;
  assert.equal(totals(platform).xp,80);
  assert.equal(totals(platform).coins,20);
});

test('an older backup without Life never starts or invents a character journey',()=>{
  const old={version:2,profile:{name:'Estudante',goal:3},learning:{lessons:['steps:0']},awards:{}};
  const restored=normalizeState(old);
  assert.equal(restored.life,null);
  assert.deepEqual(restored.learning.lessons,['steps:0']);
  assert.equal(totals(restored).xp,0);
});
