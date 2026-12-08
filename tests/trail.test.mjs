import test from 'node:test';
import assert from 'node:assert/strict';
import {nodes,sections} from '../dist/trail-content.js';
import {emptyState,normalizeState,totals,streakDays} from '../dist/platform-store.js';
import {available,finishNode,nextNode,recordAnswer,questionsFor,missionProgress} from '../dist/trail-engine.js';
function complete(state,node,date){
 if(!['lesson','chest'].includes(node.kind))for(const q of questionsFor(node))assert.equal(recordAnswer(state,node,q.answer).ok,true);
 assert.equal(finishNode(state,node,date),true);
}
test('eight sections, sixteen units and ninety-six unique steps with valid questions',()=>{
 assert.equal(sections.length,8);assert.equal(nodes.length,96);assert.equal(new Set(nodes.map(n=>n.id)).size,96);
 for(const n of nodes)for(const q of questionsFor(n)){if(q.numeric)assert.ok(Number.isFinite(q.answer));else assert.ok(q.options[q.answer]);}
});
test('locked steps reject progression, wrong answers persist, reload resumes and unlock is sequential',()=>{
 let s=emptyState();assert.equal(nextNode(s),nodes[0]);assert.equal(available(s,nodes[1]),false);
 assert.equal(finishNode(s,nodes[1]),false);assert.equal(recordAnswer(s,nodes[1],0).ok,false);
 complete(s,nodes[0]);assert.equal(available(s,nodes[1]),true);
 const q=questionsFor(nodes[1])[0];assert.equal(recordAnswer(s,nodes[1],(q.answer+1)%3).ok,false);
 s=normalizeState(JSON.parse(JSON.stringify(s)));assert.equal(s.trail.drafts[nodes[1].id].mistakes,1);
 complete(s,nodes[1]);assert.equal(s.trail.results[nodes[1].id].stars,2);assert.equal(nextNode(s),nodes[2]);
});
test('full journey rewards once, chests are optional, review improves stars without duplicating rewards',()=>{
 const s=emptyState(),date=new Date(2026,11,8,12);
 for(const n of nodes){complete(s,n,date);assert.equal(available(s,n),true);}
 assert.equal(nextNode(s),null);assert.equal(Object.keys(s.trail.results).length,96);
 assert.equal(Object.keys(s.awards).filter(k=>k.startsWith('trail-medal-')).length,16);
 const before=totals(s);for(const n of nodes)complete(s,n,date);assert.deepEqual(totals(s),before);
 assert.equal(missionProgress(s,date).every(m=>m.count>=m.target),true);assert.equal(streakDays(s,date),1);
 assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(s))).trail,s.trail);
 const skipped=emptyState();for(const n of nodes.filter(n=>n.kind!=='chest'))complete(skipped,n,date);assert.equal(nextNode(skipped),null);
});
test('partial challenge survives reload and empty or incorrect numeric responses do not pass',()=>{
 let s=emptyState();for(const n of nodes.slice(0,4))complete(s,n);
 const n=nodes[4],qs=questionsFor(n);recordAnswer(s,n,qs[0].answer);
 s=normalizeState(JSON.parse(JSON.stringify(s)));assert.equal(s.trail.drafts[n.id].step,1);
 assert.equal(recordAnswer(s,n,'').ok,false);assert.equal(finishNode(s,n),false);
 for(const question of qs.slice(1))recordAnswer(s,n,question.answer);finishNode(s,n);
 assert.equal(s.trail.results[n.id].stars,2);
 const before=totals(s);complete(s,n);assert.equal(s.trail.results[n.id].stars,3);assert.deepEqual(totals(s),before);
});
test('old backups remain valid and malformed results are ignored',()=>{
 const s=normalizeState({profile:{name:'Ana'},trail:{results:{[nodes[0].id]:{stars:3,at:'invalid'}}}});
 assert.equal(s.profile.name,'Ana');assert.deepEqual(s.trail,{results:{},drafts:{}});
});
test('expanded lessons have distinct questions and preserve progress beyond the third answer',()=>{
 for(const n of nodes.filter(n=>!['lesson','chest'].includes(n.kind))){
  const qs=questionsFor(n);assert.equal(qs.length,n.kind==='simulation'?3:5);assert.equal(new Set(qs.map(q=>q.prompt)).size,qs.length);
 }
 let s=emptyState();complete(s,nodes[0]);const n=nodes[1],qs=questionsFor(n);
 for(const q of qs.slice(0,4))recordAnswer(s,n,q.answer);
 s=normalizeState(JSON.parse(JSON.stringify(s)));assert.equal(s.trail.drafts[n.id].step,4);
 assert.equal(finishNode(s,n),false);assert.equal(recordAnswer(s,n,qs[4].answer).finished,true);assert.equal(finishNode(s,n),true);
 const previous=normalizeState({trail:{results:{[nodes[1].id]:{stars:3,at:'2026-12-08T12:00:00Z'}},drafts:{[nodes[4].id]:{step:2,mistakes:1}}}});
 assert.equal(previous.trail.results[nodes[1].id].stars,3);assert.equal(previous.trail.drafts[nodes[4].id].step,2);
});
