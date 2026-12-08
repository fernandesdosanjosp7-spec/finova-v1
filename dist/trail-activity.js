import {nodes} from './trail-content.js';
import {available,completed,nextNode,questionsFor,recordAnswer,finishNode} from './trail-engine.js';
import {escapeHTML as esc,totals} from './platform-store.js';
const mascotURL=new URL('./finova-mascot.jpeg',import.meta.url).href;
const successTitles=['Boa! Você acertou.','Mandou bem nessa escolha!','É isso! Você está aprendendo.'];

export function mountTrailActivity(host,{state,commit,icon,node,onBack,onNext}){
 const preview=!available(state,node),simple=['lesson','chest'].includes(node.kind),questions=questionsFor(node);
 let response=null,retried=false,rewards=null,destroyed=false;
 if(!preview&&!state.trail.drafts[node.id])commit(s=>{s.trail.drafts[node.id]={step:0,mistakes:0,started:true};});
 const focus=selector=>host.querySelector(selector)?.focus({preventScroll:true});
 function focusResponse(){host.querySelector('.trail-inline-feedback')?.scrollIntoView({block:'nearest',behavior:'instant'});focus('[data-response-title]');}
 function following(){const next=nodes[nodes.indexOf(node)+1];return next&&available(state,next)&&!completed(state,next)?next:nextNode(state);}
 function finishState(s){
  const before=totals(s);if(!finishNode(s,node))return false;
  const after=totals(s);rewards={xp:after.xp-before.xp,coins:after.coins-before.coins,stars:s.trail.results[node.id].stars};return true;
 }
 function next(){const target=following();if(target)onNext(target);else onBack();}
 function feedbackMarkup(){
  if(!response)return '';
  const finished=response.finished,target=finished?following():null;
  return `<section class="trail-inline-feedback ${response.ok?'is-correct':'is-retry'}" aria-label="Retorno da resposta"><div class="trail-inline-message"><img src="${mascotURL}" width="50" height="60" alt="Mascote do Finova"><div><h3 tabindex="-1" data-response-title>${icon(response.ok?'checkcircle':'bulb')} ${esc(response.title)}</h3><p>${esc(response.explanation)}</p></div></div>${finished?`<div class="trail-inline-reward" role="status"><strong>${simple?'Etapa':'Lição'} concluída!</strong><span>${rewards?.xp?`+${rewards.xp} XP · +${rewards.coins} moedas virtuais`:'Revisão registrada · recompensas anteriores preservadas'}</span>${rewards?`<span aria-label="Melhor desempenho: ${rewards.stars} de 3 estrelas">${'★'.repeat(rewards.stars)}${'☆'.repeat(3-rewards.stars)}</span>`:''}</div>`:''}<button class="btn ${response.ok?'btn-primary':'btn-secondary'}" data-proceed>${response.ok?(finished?(target?.kind==='chest'?'Abrir meu baú':target?'Próxima atividade':'Voltar à jornada'):'Próxima questão'):'Tentar novamente'} ${icon(response.ok?'arrow':'repeat')}</button></section>`;
 }
 function render(){
  if(destroyed)return;
  const draft=state.trail.drafts[node.id]||{step:0,mistakes:0};
  const index=response?.index??draft.step,q=response?.question||questions[index];
  const done=response?.ok===true,finished=response?.finished===true;
  let content;
  if(preview||node.kind==='lesson')content=`<h2 data-question-title tabindex="-1">Entenda a ideia</h2><p>${esc(node.unit.text)}</p><details><summary>Uma ideia para levar ao seu dia</summary><p>${esc(node.unit.why)}</p></details>${preview?'<p class="trail-preview">Consulta livre. Conclua as etapas anteriores para registrar esta fase.</p>':response?feedbackMarkup():`<button class="btn btn-primary" data-finish>Concluir conceito ${icon('check')}</button>`}`;
  else if(node.kind==='chest')content=`<div class="trail-chest-inline">${icon('gift')}<h2>Uma recompensa pelo seu aprendizado.</h2><p>Seu esforço merece ser celebrado. Abra o baú para registrar sua recompensa.</p>${response?feedbackMarkup():`<button class="btn btn-primary" data-finish>${completed(state,node)?'Rever meu baú':'Abrir meu baú'}</button>`}</div>`;
  else if(!q)content=`<h2>Suas respostas estão salvas.</h2><p>Vamos registrar a conclusão e continuar?</p><button class="btn btn-primary" data-resume-finish>Próxima atividade</button>`;
  else content=`<div class="trail-question-counter"><span>QUESTÃO ${index+1} DE ${questions.length}</span><strong>${finished?questions.length:draft.step} ${(finished?questions.length:draft.step)===1?"concluída":"concluídas"}</strong></div><progress max="${questions.length}" value="${finished?questions.length:draft.step}" aria-label="Questões concluídas nesta lição"></progress><h2 data-question-title tabindex="-1">${esc(q.prompt)}</h2>${q.numeric?`<form data-answer-form><label for="trail-value">Valor em reais (cenário fictício)</label><input id="trail-value" name="value" inputmode="decimal" autocomplete="off" required placeholder="Ex.: 100,00" value="${esc(response?.selected??'')}" ${done?'readonly':''} ${response&&!response.ok?'aria-invalid="true"':''}>${done?'':'<button class="btn btn-primary" type="submit">Conferir resposta</button>'}</form>`:`<div class="trail-options">${q.options.map((option,i)=>{const chosen=response?.selected===i;return `<button data-option="${i}" class="${chosen?(done?'trail-option-correct':'trail-option-retry'):''}" ${done?'disabled':''}><span>${String.fromCharCode(65+i)}</span>${esc(option)}${chosen?icon(done?'checkcircle':'bulb'):''}</button>`;}).join('')}</div>`}${feedbackMarkup()}`;
  host.innerHTML=`<div class="trail-activity trail-lesson-inline"><button class="text-link" data-back>${icon('chevron')} Voltar à jornada</button><span class="eyebrow">SEÇÃO ${node.s+1} · UNIDADE ${node.u+1} · ${esc(node.label.toUpperCase())}</span><h1>${esc(node.unit.title)}</h1><article class="trail-activity-card">${content}</article><p class="trail-note">Aprender inclui tentar novamente. Seu progresso fica salvo para continuar no seu ritmo.</p></div>`;
  host.querySelector('[data-back]').onclick=()=>onBack(finished?nextNode(state)?.id:null);
  host.querySelector('[data-finish]')?.addEventListener('click',()=>{let ok;commit(s=>{ok=finishState(s);});if(!ok)return;response={ok:true,finished:true,title:node.kind==='chest'?'Recompensa recebida!':'Mais uma ideia para sua vida!',explanation:node.kind==='chest'?'Seu esforço ficou registrado. Você pode seguir com o próximo aprendizado.':'Você concluiu a leitura. Agora pode experimentar essa ideia na prática.'};render();focus('[data-response-title]');});
  host.querySelector('[data-resume-finish]')?.addEventListener('click',()=>{let ok;commit(s=>{ok=finishState(s);});if(ok)next();});
  host.querySelectorAll('[data-option]').forEach(button=>button.onclick=()=>answer(Number(button.dataset.option)));
  host.querySelector('[data-answer-form]')?.addEventListener('submit',e=>{e.preventDefault();answer(new FormData(e.target).get('value').trim().replace(',','.'));});
  host.querySelector('[data-proceed]')?.addEventListener('click',()=>{if(response.finished){next();return;}const correct=response.ok;response=null;if(correct)retried=false;render();host.querySelector('[data-question-title]')?.scrollIntoView({block:'nearest',behavior:'instant'});focus('[data-question-title]');});
 }
 function answer(value){
  if(response?.ok||preview)return;
  const index=state.trail.drafts[node.id]?.step||0,question=questions[index];let result;
  commit(s=>{result=recordAnswer(s,node,value);if(result.ok&&result.finished)finishState(s);});
  if(!result||!question||!result.explanation)return;
  response={...result,index,question,selected:value,title:result.ok?(retried?'Você tentou de novo e conseguiu!':successTitles[(node.s+node.u+index)%successTitles.length]):'Tudo bem errar. Vamos entender juntos.',explanation:result.ok?result.explanation:`${result.explanation} Leia a dica e tente outra vez: você pode aprender com cada tentativa.`};
  if(!result.ok)retried=true;
  render();focusResponse();
 }
 render();focus('[data-question-title]');
 return {destroy(){destroyed=true;}};
}
