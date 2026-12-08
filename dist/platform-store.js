import {normalizeSimulator} from './simulator.js';
import {normalizeLife} from './life-engine.js';
import {normalizeTrail} from './trail-engine.js';

export const PLATFORM_KEY = 'finova-platform-v2';

export function emptyState() {
  return {version:2,profile:{name:'Estudante',goal:3},learning:{lessons:[],exercises:[],answers:[],quizResults:{},stories:{}},trail:{results:{},drafts:{}},simulator:null,life:null,awards:{},practiceDays:[]};
}

const uniqueStrings = value => [...new Set(Array.isArray(value) ? value.filter(x=>typeof x==='string'&&x.length<100) : [])];
const integer = (value,max=1000000) => Number.isSafeInteger(value)&&value>=0&&value<=max ? value : 0;
const safeKey = value => !['__proto__','constructor','prototype'].includes(value);
export function dayKey(date=new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function normalizeState(raw) {
  const state=emptyState();
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return state;
  if(typeof raw.profile?.name==='string'&&raw.profile.name.trim())state.profile.name=raw.profile.name.trim().slice(0,32);
  if([1,3,5].includes(raw.profile?.goal))state.profile.goal=raw.profile.goal;
  for(const key of ['lessons','exercises','answers'])state.learning[key]=uniqueStrings(raw.learning?.[key]);
  if(raw.learning?.quizResults&&typeof raw.learning.quizResults==='object'){
    for(const [id,result] of Object.entries(raw.learning.quizResults)){
      if(safeKey(id)&&result&&Number.isInteger(result.score)&&result.score>=0&&result.score<=4&&result.total===4)state.learning.quizResults[id]={score:result.score,total:4,completedAt:typeof result.completedAt==='string'?result.completedAt:''};
    }
  }
  if(raw.learning?.stories&&typeof raw.learning.stories==='object'&&!Array.isArray(raw.learning.stories)){
    for(const [id,value] of Object.entries(raw.learning.stories))if(safeKey(id)&&value&&typeof value==='object')state.learning.stories[id]=value;
  }
  if(raw.simulator&&typeof raw.simulator==='object'&&!Array.isArray(raw.simulator))state.simulator=normalizeSimulator(raw.simulator);
  state.life=normalizeLife(raw.life);
  state.trail=normalizeTrail(raw.trail);
  state.practiceDays=uniqueStrings(raw.practiceDays).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
  if(raw.awards&&typeof raw.awards==='object'){
    for(const [id,reward] of Object.entries(raw.awards)){
      if(!safeKey(id)||!reward||typeof reward!=='object'||typeof reward.label!=='string')continue;
      state.awards[id]={xp:integer(reward.xp),coins:integer(reward.coins),label:reward.label.slice(0,150),at:typeof reward.at==='string'?reward.at:''};
    }
  }
  return state;
}
export function totals(state) {
  const result=Object.values(state.awards).reduce((sum,r)=>({xp:sum.xp+r.xp,coins:sum.coins+r.coins}),{xp:0,coins:0});
  return {...result,level:Math.floor(result.xp/250)+1,levelProgress:result.xp%250};
}
export function addAward(state,id,xp,coins,label,date=new Date()) {
  if(typeof id!=='string'||!id||!safeKey(id)||Object.hasOwn(state.awards,id))return false;
  state.awards[id]={xp:integer(xp),coins:integer(coins),label:String(label).slice(0,150),at:date.toISOString()};
  const day=dayKey(date);
  if(!state.practiceDays.includes(day))state.practiceDays.push(day);
  return true;
}
export function streakDays(state,date=new Date()) {
  const days=new Set(state.practiceDays),cursor=new Date(date.getFullYear(),date.getMonth(),date.getDate(),12);
  if(!days.has(dayKey(cursor)))cursor.setDate(cursor.getDate()-1);
  let count=0;
  while(days.has(dayKey(cursor))){count++;cursor.setDate(cursor.getDate()-1);}
  return count;
}
export function dailyActivities(state,date=new Date()) {
  return Object.entries(state.awards).filter(([id,reward])=>!id.startsWith('mission-')&&!id.startsWith('legacy-')&&reward.at&&dayKey(new Date(reward.at))===dayKey(date)).length;
}
export const escapeHTML = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
