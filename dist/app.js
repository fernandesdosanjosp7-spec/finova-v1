import {journeyMarkup} from './journey.js';
import {levels} from './questions.js';
import {icon} from './icons.js';
import {mountFinance} from './finance.js';
import {mountInvestments} from './investments.js';
import {STORAGE_KEY,emptyProgress,normalizeProgress,countLevel,currentLevel,isUnlocked,recordAnswer,streak,bestStreak} from './progress.js';

const main=document.querySelector('#main');
const lesson=document.querySelector('#lesson-dialog');
let progress=emptyProgress();
try{progress=normalizeProgress(JSON.parse(localStorage.getItem(STORAGE_KEY)),levels);}catch{}
let toastTimer;
let financeView;
function toast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),3600);}
function reconcileProgress(value){
 const saved=normalizeProgress(value,levels);
 progress=normalizeProgress({mastered:[...progress.mastered,...saved.mastered],practiceDays:[...progress.practiceDays,...saved.practiceDays]},levels);
}
function refreshStoredProgress(){try{reconcileProgress(JSON.parse(localStorage.getItem(STORAGE_KEY)));}catch{}}
function saveProgress(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(progress));}catch{toast('O navegador não permitiu salvar. Mantenha esta página aberta para continuar.');}}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));



function updateHeader(){const days=streak(progress);document.querySelector('#header-streak').innerHTML=`${icon('fire')} ${days} ${days===1?'dia':'dias'}`;document.querySelector('#header-xp').innerHTML=`${icon('bolt')} ${progress.mastered.length*10} XP`;}
function heading(eyebrow,title,description){return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div><span class="date-chip">${icon('sun')} No seu tempo, no seu ritmo</span></div>`;}
function renderJourney(){
 const allDone=progress.mastered.length===20,active=currentLevel(progress,levels);
 main.innerHTML=journeyMarkup(progress);
 document.querySelector('#start-journey').onclick=()=>startLevel(allDone?0:levels.indexOf(active));
 document.querySelector('#journey-help').onclick=openHelp;
 main.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>startLevel(Number(b.dataset.level)));
}
function renderAchievements(){
 const badges=[{title:'Primeiro XP',description:'Acerte sua primeira questão.',earned:progress.mastered.length>0,icon:'bolt'},...levels.map(l=>({title:['Base desbloqueada','No controle','Virada de jogo','Visão de futuro'][l.id-1],description:`Conclua o nível ${l.id}: ${l.title.toLowerCase()}.`,earned:countLevel(progress,l)===5,icon:l.icon})),{title:'No ritmo',description:'Pratique por três dias seguidos.',earned:bestStreak(progress)>=3,icon:'fire'}];
 const unlocked=badges.filter(b=>b.earned).length;
 main.innerHTML=`${heading('RESPEITA A EVOLUÇÃO','Cada conquista é sua.','Desafios vencidos, conhecimento que fica. Dá uma olhada no seu progresso.')}<section class="achievements-intro">${icon('trophy')}<div><h2>${unlocked} de ${badges.length} conquistas desbloqueadas</h2><p>${unlocked?'Você está mandando bem. Continue jogando para desbloquear as próximas conquistas.':'Seu primeiro XP está a uma questão de distância. Bora buscar?'} <a href="#jornada" class="text-button">Voltar para a jornada ${icon('arrow')}</a></p></div></section><section class="badges-grid" aria-label="Suas conquistas">${badges.map(b=>`<article class="badge-card ${b.earned?'earned':''}"><div class="badge-emblem">${icon(b.icon)}</div><h3>${b.title}</h3><p>${b.description}</p><span class="badge-status">${icon(b.earned?'check':'lock')}${b.earned?'Desbloqueada':'Em progresso'}</span></article>`).join('')}</section>`;
}
function render(){financeView?.destroy();financeView=null;const page=['financeiro','conquistas','investir'].includes(location.hash.slice(1))?location.hash.slice(1):'jornada';document.querySelectorAll('[data-page]').forEach(el=>{el.classList.toggle('active',el.dataset.page===page);if(el.dataset.page===page)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});updateHeader();if(page==='financeiro'||page==='investir'){main.innerHTML=page==='investir'?heading('CONHECIMENTO QUE RENDE','Aprender a investir.','Entenda as possibilidades, teste suas escolhas e avance no seu ritmo.'):'';const content=document.createElement('div');main.append(content);financeView=page==='investir'?mountInvestments(content,{toast}):mountFinance(content,{icon,toast});}else if(page==='conquistas')renderAchievements();else renderJourney();}
window.addEventListener('hashchange',()=>{render();window.scrollTo({top:0,behavior:'instant'});});

function openHelp(){const dialog=document.querySelector('#help-dialog');dialog.innerHTML=`<div class="dialog-title-row"><h2 id="help-title">Bora entender o jogo?</h2><button class="icon-button" id="close-help" aria-label="Fechar ajuda">${icon('close')}</button></div><p class="help-intro">Na Finova, aprender e cuidar da grana andam juntos.</p><ol class="help-steps"><li><span><strong>Aprenda com 20 questões.</strong><br>São quatro níveis com situações do dia a dia.</span></li><li><span><strong>Acerte cinco e avance.</strong><br>Cada questão diferente vale 10 XP. Errou? Leia a explicação e tente outra vez.</span></li><li><span><strong>Pratique na sua planilha.</strong><br>Registre receitas e despesas na aba Meu dinheiro, organizada a partir do modelo enviado.</span></li></ol><p class="help-footnote">Seu progresso e seus lançamentos ficam neste navegador. Exporte seus registros financeiros em CSV para guardar uma cópia.</p>`;document.querySelector('#close-help').onclick=()=>dialog.close();dialog.showModal();}
document.querySelector('#help-button').onclick=openHelp;
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});

let session;
function startLevel(index){
 refreshStoredProgress();
 if(!isUnlocked(progress,levels,index))return;
 const level=levels[index],review=countLevel(progress,level)===5;
 session={index,level,review,queue:review?[...level.questions]:level.questions.filter(q=>!progress.mastered.includes(q.id)),position:0,selected:null,checked:false,earned:0};
 renderQuestion();
 if(!lesson.open)lesson.showModal();
}
function renderQuestion(){
 const s=session,q=s.queue[s.position],count=s.review?s.position:countLevel(progress,s.level);
 s.selected=null;s.checked=false;
 lesson.innerHTML=`<div class="lesson-header"><button class="lesson-back" id="close-lesson" aria-label="Pausa e volta para a jornada">${icon('close')}</button><span class="lesson-label">Nível ${s.level.id}</span><div class="lesson-progress progress-track" role="progressbar" aria-label="Questões do nível" aria-valuenow="${count}" aria-valuemin="0" aria-valuemax="5"><span style="width:${count*20}%"></span></div><span class="lesson-count">${count} de 5 ${s.review?'revisadas':'acertos'}</span></div><div class="lesson-body"><div class="question-topic">${s.review?'REVISÃO · ':''}${s.level.title}</div><h2 id="lesson-title">${q.prompt}</h2><div class="answer-options">${q.options.map((text,i)=>`<button class="answer-option" data-option="${i}" aria-pressed="false"><span class="option-letter">${String.fromCharCode(65+i)}</span><span>${text}</span></button>`).join('')}</div><div id="lesson-feedback" aria-live="polite"></div></div><div class="lesson-actions"><span>${s.review?'Revisar fortalece o aprendizado.':'Um acerto. Mais perto do próximo nível.'}</span><button class="primary-button" id="check-answer" disabled>Verificar resposta ${icon('check')}</button></div>`;
 document.querySelector('#close-lesson').onclick=()=>{lesson.close();render();};
 lesson.querySelectorAll('[data-option]').forEach(button=>button.onclick=()=>{if(s.checked)return;s.selected=Number(button.dataset.option);lesson.querySelectorAll('[data-option]').forEach(b=>{const selected=Number(b.dataset.option)===s.selected;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});document.querySelector('#check-answer').disabled=false;});
 document.querySelector('#check-answer').onclick=checkAnswer;
}
function checkAnswer(){
 const s=session;if(s.selected===null||s.checked)return;s.checked=true;
 refreshStoredProgress();
 const q=s.queue[s.position],result=recordAnswer(progress,levels,q.id,s.selected),correct=result.correct;
 if(correct){progress=result.progress;s.earned+=result.earned;saveProgress();updateHeader();}
 const options=lesson.querySelectorAll('[data-option]');
 options.forEach(b=>{b.disabled=true;b.classList.remove('selected');if(Number(b.dataset.option)===s.selected)b.classList.add(correct?'correct':'incorrect');});
 document.querySelector('#lesson-feedback').innerHTML=`<div class="lesson-feedback ${correct?'':'wrong'}"><strong>${icon(correct?'check':'bulb')}${correct?(result.earned?'Boa! Mais um passo. +10 XP':'Isso mesmo! Aprendizado fortalecido.'):'Tudo bem. Aprender também é tentar.'}</strong><p>${q.explanation}</p></div>`;
 const next=document.querySelector('#check-answer');next.innerHTML=`${correct?(s.position===s.queue.length-1?'Concluir nível':'Continuar'):'Tentar novamente'} ${icon(correct?'arrow':'repeat')}`;
 next.onclick=()=>{if(!correct){renderQuestion();return;}s.position++;if(s.position>=s.queue.length)renderCompletion();else renderQuestion();};
 next.focus();
 document.querySelector('#lesson-feedback').scrollIntoView({block:'nearest',behavior:'smooth'});
}
function renderCompletion(){
 const s=session,final=s.index===levels.length-1;
 lesson.innerHTML=`<div class="completion"><div class="completion-emblem">${icon(final?'trophy':'seed')}</div><div class="question-topic">${s.review?'REVISÃO CONCLUÍDA':'NOVO NÍVEL DESBLOQUEADO'}</div><h2 id="lesson-title">${s.review?'Tá na memória!':final?'Você zerou a trilha!':'Passou de fase!'}</h2><p>${s.review?'Revisão completa. Esse conhecimento já faz parte do seu repertório.':final?'Você concluiu as 20 questões. Agora é hora de levar esse aprendizado para a vida real.':`Você completou “${s.level.title}”. O próximo passo da sua jornada já está disponível.`}</p><div class="completion-stats"><div><strong>5/5</strong>acertos no nível</div><div><strong>+${s.earned}</strong>XP conquistados</div></div><button id="next-level" class="primary-button">${final?'Ver minhas conquistas':s.review?'Voltar para a jornada':'Ir para o próximo nível'} ${icon('arrow')}</button><button id="finish-lesson" class="secondary-button">${final?'Abrir controle financeiro':'Fazer uma pausa'}</button></div>`;
 document.querySelector('#next-level').onclick=()=>{if(!final&&!s.review){render();startLevel(s.index+1);}else{lesson.close();location.hash=final?'conquistas':'jornada';render();}};
 document.querySelector('#finish-lesson').onclick=()=>{lesson.close();if(final)location.hash='financeiro';render();};
 document.querySelector('#next-level').focus();render();
}
lesson.addEventListener('close',()=>render());
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY){try{reconcileProgress(JSON.parse(event.newValue));updateHeader();if(!lesson.open)render();}catch{}}});
render();
