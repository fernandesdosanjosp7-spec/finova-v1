import {nodes,sections} from './trail-content.js';
import {addAward,dayKey} from './platform-store.js';
import {practiceBank} from './trail-practice.js';

export function normalizeTrail(raw){
 const result={results:{},drafts:{}};
 for(const node of nodes){
  const r=raw?.results?.[node.id];
  if(r&&Number.isInteger(r.stars)&&r.stars>=1&&r.stars<=3&&typeof r.at==='string'&&Number.isFinite(Date.parse(r.at)))result.results[node.id]={stars:r.stars,at:r.at};
  const d=raw?.drafts?.[node.id];
  if(d&&Number.isInteger(d.step)&&d.step>=0&&d.step<=questionsFor(node).length)result.drafts[node.id]={step:d.step,mistakes:Math.min(999,Math.max(0,Number.isInteger(d.mistakes)?d.mistakes:0)),started:true};
 }
 return result;
}
export const completed=(state,node)=>!!state.trail.results[node.id];
export function available(state,node){
 const index=nodes.indexOf(node);
 return nodes.slice(0,index).filter(n=>n.kind!=='chest').every(n=>completed(state,n));
}
export const nextNode=state=>nodes.find(n=>n.kind!=='chest'&&!completed(state,n))||null;
export function questionsFor(node){
 const u=node.unit,other=sections[node.s].units[1-node.u];
 const current={prompt:u.question,options:u.options,answer:u.answer,why:u.why};
 const recall={prompt:other.question,options:other.options,answer:other.answer,why:other.why};
 const extra=practiceBank[node.s*2+node.u];
 if(node.kind==='simulation')return [{...u.simulation,numeric:true},...extra.calculations];
 if(node.kind==='review')return [current,{prompt:'Qual hábito ajuda a aprender com uma decisão?',options:['Rever o resultado e ajustar o plano','Ignorar o resultado','Repetir sem observar'],answer:0,why:'Rever as consequências transforma uma experiência em aprendizagem.'},...extra.choices,{...u.simulation,numeric:true}];
 if(node.kind==='challenge')return [current,{...u.simulation,numeric:true},node.u===1?recall:{prompt:'O plano deixou de caber na renda. Qual o próximo passo?',options:['Manter tudo sem conferir','Ajustar valores, prioridades ou prazo','Abandonar todo registro'],answer:1,why:'Um plano pode ser ajustado à sua realidade.'},...extra.choices];
 return [current,...extra.choices,...extra.calculations];
}
export function recordAnswer(state,node,value){
 if(!available(state,node)||['lesson','chest'].includes(node.kind))return {ok:false};
 const draft=state.trail.drafts[node.id]||{step:0,mistakes:0,started:true};
 const qs=questionsFor(node),q=qs[draft.step];
 if(!q)return {ok:false};
 const valid=q.numeric?String(value).trim()!==''&&Number.isFinite(Number(value))&&Math.abs(Number(value)-q.answer)<0.005:Number.isInteger(value)&&value===q.answer;
 if(valid)draft.step++;else draft.mistakes=Math.min(999,draft.mistakes+1);
 state.trail.drafts[node.id]=draft;
 return {ok:valid,finished:draft.step===qs.length,explanation:q.numeric?q.explanation:q.why};
}
export function missionProgress(state,date=new Date()){
 const today=dayKey(date),start=new Date(date.getFullYear(),date.getMonth(),date.getDate(),12);start.setDate(start.getDate()-((start.getDay()+6)%7));
 const week=dayKey(start),results=Object.values(state.trail.results);
 const key=r=>dayKey(new Date(r.at));
 return [{id:`daily-${today}`,title:'Um passo hoje',count:results.filter(r=>key(r)===today).length,target:1,xp:20,coins:5}, {id:`weekly-${week}`,title:'Cinco passos nesta semana',count:results.filter(r=>key(r)>=week&&key(r)<=today).length,target:5,xp:75,coins:20}];
}
export function finishNode(state,node,date=new Date()){
 if(!available(state,node))return false;
 if(!['lesson','chest'].includes(node.kind)&&(state.trail.drafts[node.id]?.step||0)<questionsFor(node).length)return false;
 const mistakes=state.trail.drafts[node.id]?.mistakes||0,stars=Math.max(1,3-Math.min(2,mistakes));
 const previous=state.trail.results[node.id];
 state.trail.results[node.id]={stars:Math.max(stars,previous?.stars||0),at:previous?.at||date.toISOString()};
 delete state.trail.drafts[node.id];
 addAward(state,`trail-${node.id}`,node.kind==='chest'?15:node.kind==='challenge'?50:20,node.kind==='chest'?30:5,`${node.label}: ${node.unit.title}`,date);
 for(const mission of missionProgress(state,date))if(mission.count>=mission.target)addAward(state,`trail-${mission.id}`,mission.xp,mission.coins,mission.title,date);
 if(node.kind==='challenge')addAward(state,`trail-medal-s${node.s}u${node.u}`,25,10,`Medalha: ${node.unit.title}`,date);
 return true;
}
