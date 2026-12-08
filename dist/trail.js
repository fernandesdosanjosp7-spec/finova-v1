import {mountTrailActivity} from './trail-activity.js';
import {nodes,sections} from './trail-content.js';
import {available,completed,nextNode} from './trail-engine.js';
import {escapeHTML as esc} from './platform-store.js';

const mascotURL=new URL('./finova-mascot.jpeg',import.meta.url).href;
const mascot=(className='')=>`<img class="trail-mascot ${className}" src="${mascotURL}" alt="Mascote do Finova: robô branco com detalhes verdes, sorrindo e fazendo sinal de positivo" width="1066" height="1280" decoding="async">`;
export function mountTrail(host,{state,commit,icon}){
 host.classList.add('trail-host');
 let observer,activity=null,justUnlocked=null;
 const scrollNext=()=>{const next=nextNode(state);host.querySelector(`[data-node="${next?.id||nodes.at(-1).id}"]`)?.scrollIntoView({block:'center',behavior:'instant'});};
 function renderPath(auto=false){
  activity?.destroy();activity=null;observer?.disconnect();const next=nextNode(state),done=nodes.filter(n=>completed(state,n)).length;
  host.innerHTML=`<div class="trail-shell"><div class="trail-main"><div class="trail-intro"><span class="eyebrow">MINHA JORNADA</span><h1>Seu futuro começa<br>no próximo passo<span>.</span></h1><p>Pequenas descobertas. Escolhas mais conscientes.</p><div class="trail-overall"><span>${done} de ${nodes.length} etapas</span><progress max="${nodes.length}" value="${done}" aria-label="Progresso da jornada"></progress><strong>${Math.round(done/nodes.length*100)}%</strong></div></div><header class="trail-current"><span class="trail-current-icon trail-mascot-avatar">${mascot()}</span><div><small data-current-section>SEÇÃO ${(next?.s||0)+1} · UNIDADE ${(next?.u||0)+1}</small><strong data-current-subject>${esc(next?.unit.title||'Jornada concluída!')}</strong></div><button class="icon-btn" data-next aria-label="Ir à próxima atividade">${icon('arrow')}</button></header><div class="trail-path">${sections.map((section,s)=>({section,s})).reverse().map(({section,s})=>`<section class="trail-section" aria-labelledby="trail-section-${s}"><div class="trail-section-title"><span>SEÇÃO ${s+1}</span><h2 id="trail-section-${s}">${esc(section.title)}</h2></div>${section.units.map((unit,u)=>({unit,u})).reverse().map(({unit,u})=>`<div class="trail-unit" data-section="${s}" data-unit="${u}"><h3><span>UNIDADE ${u+1}</span>${esc(unit.title)}</h3><div class="trail-unit-path"><svg class="trail-connector" viewBox="0 0 360 660" preserveAspectRatio="none" aria-hidden="true"><path d="M180 55 C180 110 280 110 280 165 S180 220 180 275 S80 330 80 385 S180 440 180 495 S280 550 280 605"/></svg>${nodes.filter(n=>n.s===s&&n.u===u).reverse().map(n=>{
   const done=completed(state,n),open=available(state,n),draft=state.trail.drafts[n.id];
   const status=done?'done':!open?'locked':draft?'started':'available';
   return `<div class="trail-stop stop-${n.k} ${status}">${n===next?'<span class="trail-start">'+(draft?'CONTINUAR':'COMECE AQUI')+'</span>':''}<button class="trail-node ${justUnlocked===n.id?'trail-unlock':''}" data-node="${n.id}" aria-label="${esc(`${n.label}: ${unit.title}. ${done?'Concluída':!open?'Bloqueada para progressão; consultar conteúdo':draft?'Em andamento':'Disponível'}`)}" ${n===next?'aria-current="step"':''}>${icon(done?'check':!open?'lock':n.icon)}</button><span class="trail-node-label">${n.label}</span>${done?`<span class="trail-stars" aria-label="${state.trail.results[n.id].stars} de 3 estrelas">${'★'.repeat(state.trail.results[n.id].stars)}${'☆'.repeat(3-state.trail.results[n.id].stars)}</span>`:''}</div>`;
  }).join('')}</div></div>`).join('')}</section>`).join('')}</div><p class="trail-note">Moedas virtuais sem valor monetário. Você pode consultar os conceitos de qualquer etapa, sem gastar moedas.</p><details class="trail-legacy"><summary>Outras atividades e ferramentas</summary><a href="#aulas">Módulos anteriores</a><a href="#simulador">Simulador guiado</a><a href="#financeiro">Meu dinheiro</a><a href="#investir">Explorar investimentos</a></details></div></div>`;
  host.querySelector('[data-next]').onclick=scrollNext;
  host.querySelectorAll('[data-node]').forEach(b=>b.onclick=()=>open(nodes.find(n=>n.id===b.dataset.node)));
  observer=new IntersectionObserver(entries=>{const entry=entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top)[0];if(!entry)return;const {section:s,unit:u}=entry.target.dataset;host.querySelector('[data-current-section]').textContent=`SEÇÃO ${+s+1} · UNIDADE ${+u+1}`;host.querySelector('[data-current-subject]').textContent=sections[s].units[u].title;},{rootMargin:'-150px 0px -55% 0px'});
  host.querySelectorAll('.trail-unit').forEach(el=>observer.observe(el));
  if(auto)scrollNext();
 }
 function open(node){
  observer?.disconnect();activity?.destroy();
  activity=mountTrailActivity(host,{state,commit,icon,node,onBack:unlocked=>{justUnlocked=unlocked||null;renderPath(true);},onNext:open});
  host.scrollIntoView({block:'start',behavior:'instant'});
 }
 renderPath(true);
 return {destroy(){observer?.disconnect();activity?.destroy();}};
}