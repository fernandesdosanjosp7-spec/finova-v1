import {levels} from './questions.js';
import {icon} from './icons.js';
import {mountFinance} from './finance.js';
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

const finovaArt="<svg viewBox=\"0 0 380 310\" fill=\"none\" aria-hidden=\"true\"><circle cx=\"207\" cy=\"153\" r=\"121\" stroke=\"#554777\" stroke-width=\"1.5\"/><circle cx=\"207\" cy=\"153\" r=\"91\" stroke=\"#554777\" stroke-dasharray=\"5 8\"/><path d=\"m72 91 8-20 8 20 20 8-20 8-8 20-8-20-20-8Z\" fill=\"#CCF774\"/><path d=\"m305 204 5-13 5 13 13 5-13 5-5 13-5-13-13-5Z\" fill=\"#B59DFF\"/><g transform=\"rotate(-12 196 163)\"><rect x=\"108\" y=\"87\" width=\"181\" height=\"137\" rx=\"23\" fill=\"#1B172C\"/><rect x=\"102\" y=\"78\" width=\"181\" height=\"137\" rx=\"23\" fill=\"#AC8BFF\"/><path d=\"M105 173h175v20a22 22 0 0 1-22 22H127a22 22 0 0 1-22-22Z\" fill=\"#9269EE\"/><rect x=\"118\" y=\"94\" width=\"149\" height=\"91\" rx=\"12\" fill=\"#D2F874\"/><path d=\"M137 111h32m-32 10h20\" stroke=\"#697E38\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"m201 114-21 29h18l-4 23 29-35h-20l5-17Z\" fill=\"#34451C\"/><rect x=\"102\" y=\"137\" width=\"181\" height=\"78\" rx=\"18\" fill=\"#AC8BFF\"/><path d=\"M107 153h170\" stroke=\"#BCA2FF\" stroke-width=\"2\"/><path d=\"M135 181h33m-33 8h19\" stroke=\"#4A3676\" stroke-width=\"3\" stroke-linecap=\"round\"/><rect x=\"237\" y=\"155\" width=\"60\" height=\"40\" rx=\"11\" fill=\"#7451C3\"/><circle cx=\"254\" cy=\"175\" r=\"5\" fill=\"#D8FC83\"/></g><g transform=\"rotate(14 292 86)\"><rect x=\"245\" y=\"58\" width=\"94\" height=\"43\" rx=\"13\" fill=\"#D2F874\"/><path d=\"m260 77 5 5 10-11\" stroke=\"#3C5222\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><text x=\"284\" y=\"85\" font-family=\"sans-serif\" font-size=\"17\" font-weight=\"700\" fill=\"#35461E\">+10</text></g><g transform=\"rotate(-13 100 244)\"><rect x=\"41\" y=\"224\" width=\"116\" height=\"37\" rx=\"12\" fill=\"#49405F\" stroke=\"#685B84\"/><path d=\"m57 235 4 6-4 6m8-6h7\" stroke=\"#D4F37D\" stroke-width=\"2\" stroke-linecap=\"round\"/><text x=\"82\" y=\"248\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"700\" fill=\"white\">LEVEL UP</text></g><circle cx=\"284\" cy=\"248\" r=\"24\" fill=\"#B7D95C\"/><circle cx=\"280\" cy=\"244\" r=\"24\" fill=\"#D2F874\"/><circle cx=\"280\" cy=\"244\" r=\"17\" stroke=\"#94AD47\" stroke-width=\"1.5\"/><path d=\"M285 236c-11-4-15 7-5 9 9 3 4 13-5 8m5-22v27\" stroke=\"#687D2E\" stroke-width=\"2\" stroke-linecap=\"round\"/><circle cx=\"321\" cy=\"137\" r=\"4\" fill=\"#A98CDD\"/><circle cx=\"120\" cy=\"41\" r=\"4\" fill=\"#8874A5\"/><path d=\"M194 266v11m-5-5h10\" stroke=\"#8C78AF\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>";

function updateHeader(){const days=streak(progress);document.querySelector('#header-streak').innerHTML=`${icon('fire')} ${days} ${days===1?'dia':'dias'}`;document.querySelector('#header-xp').innerHTML=`${icon('bolt')} ${progress.mastered.length*10} XP`;}
function heading(eyebrow,title,description){return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div><span class="date-chip">${icon('sun')} No seu tempo, no seu ritmo</span></div>`;}
function renderJourney(){
 const active=currentLevel(progress,levels),total=progress.mastered.length,allDone=total===20;
 main.innerHTML=`${heading('BEM-VINDO À FINOVA','Seu futuro. Suas regras.','Aprenda a cuidar da grana, uma missão de cada vez.')}
 <section class="hero" aria-labelledby="hero-title"><div class="hero-copy"><span class="hero-tag">${icon('bolt')} SUA PRÓXIMA FASE COMEÇA AQUI</span><h2 id="hero-title">${allDone?'Missão completa.<br>Você foi além.':'Sua grana merece<br>um upgrade.'}</h2><p>${allDone?'20 desafios concluídos. Agora leve esse conhecimento para as suas escolhas do dia a dia.':'Desafios curtos, zero enrolação. Aprenda sobre dinheiro e ganhe confiança a cada acerto.'}</p><button class="primary-button" id="start-journey">${allDone?'Revisar desafios':total?'Continuar minha missão':'Bora começar'} ${icon('arrow')}</button><span class="hero-micro">${icon('clock')} 5 questões por nível</span></div><div class="hero-art">${finovaArt}</div></section>
 <section class="stats-row" aria-label="Seu progresso"><div class="stat-card"><div class="stat-symbol">${icon('flag')}</div><div><div class="stat-label">Nível atual</div><div class="stat-value">Nível ${active.id}<small>· ${allDone?'Trilha completa':active.id===1?'Primeira fase':'Em evolução'}</small></div><div class="stat-detail">${active.title}</div></div></div><div class="stat-card"><div class="stat-symbol peach">${icon('check')}</div><div><div class="stat-label">Questões resolvidas</div><div class="stat-value">${total} <small>de 20 questões</small></div><div class="stat-detail">${total===0?'Cada acerto é um novo passo':`${Math.round(total/20*100)}% da jornada concluída`}</div></div></div><div class="stat-card"><div class="stat-symbol lilac">${icon('bolt')}</div><div><div class="stat-label">Seu aprendizado vale</div><div class="stat-value">${total*10} <small>XP acumulados</small></div><div class="stat-detail">10 XP por novo acerto</div></div></div></section>
 <section aria-labelledby="journey-title"><div class="section-heading"><div><h2 id="journey-title">Sua trilha de desafios</h2><p>Acerte 5 questões para desbloquear o próximo nível.</p></div><button class="text-button" id="journey-help">Como funciona ${icon('help')}</button></div><div class="level-grid">${levels.map((level,index)=>{
 const count=countLevel(progress,level),unlocked=isUnlocked(progress,levels,index),done=count===5;
 return `<article class="level-card ${done?'completed':unlocked?'available':'locked'}"><div class="level-top"><div class="level-icon">${icon(level.icon)}</div><span class="level-number">0${level.id}</span></div><div class="level-status">${icon(done?'check':unlocked?'bolt':'lock')}${done?'Concluído':unlocked?'Sua missão':'Próxima fase'}</div><h3>${level.title}</h3><p>${level.subtitle}</p><div class="level-progress-label"><span>${count}/5 acertos</span>${icon(done?'check':unlocked?'bolt':'lock')}</div><div class="progress-track" role="progressbar" aria-label="${level.title}" aria-valuenow="${count}" aria-valuemin="0" aria-valuemax="5"><span style="width:${count*20}%"></span></div>${unlocked?`<button class="level-button" data-level="${index}">${done?'Revisar nível':count?'Continuar nível':'Jogar este nível'} ${icon('arrow')}</button>`:`<span class="level-lock-note" data-locked-level="${index}">${icon('lock')} Libera ao concluir o nível ${index}</span>`}</article>`;
 }).join('')}</div></section>
 <div class="bottom-grid"><article class="daily-card"><div class="daily-symbol">${icon('bulb')}</div><div><div class="mini-label">DICA RÁPIDA</div><h3>Sua grana também tem uma história.</h3><p>Anote um gasto de hoje. Entender para onde o dinheiro vai é o começo de um bom plano.</p></div></article><article class="finance-cta">${icon('wallet')}<div><h3>Aprendeu? Agora coloca em prática.</h3><p>Entradas, saídas e saldo. Tudo no seu radar.</p><a href="#financeiro" class="text-button">Organizar minha grana ${icon('arrow')}</a></div></article></div>`;
 document.querySelector('#start-journey').onclick=()=>startLevel(allDone?0:levels.indexOf(active));
 document.querySelector('#journey-help').onclick=openHelp;
 main.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>startLevel(Number(b.dataset.level)));
}
function renderAchievements(){
 const badges=[{title:'Primeiro XP',description:'Acerte sua primeira questão.',earned:progress.mastered.length>0,icon:'bolt'},...levels.map(l=>({title:['Base desbloqueada','No controle','Virada de jogo','Visão de futuro'][l.id-1],description:`Conclua o nível ${l.id}: ${l.title.toLowerCase()}.`,earned:countLevel(progress,l)===5,icon:l.icon})),{title:'No ritmo',description:'Pratique por três dias seguidos.',earned:bestStreak(progress)>=3,icon:'fire'}];
 const unlocked=badges.filter(b=>b.earned).length;
 main.innerHTML=`${heading('RESPEITA A EVOLUÇÃO','Cada conquista é sua.','Desafios vencidos, conhecimento que fica. Dá uma olhada no seu progresso.')}<section class="achievements-intro">${icon('trophy')}<div><h2>${unlocked} de ${badges.length} conquistas desbloqueadas</h2><p>${unlocked?'Você está mandando bem. Continue jogando para desbloquear as próximas conquistas.':'Seu primeiro XP está a uma questão de distância. Bora buscar?'} <a href="#jornada" class="text-button">Voltar para a jornada ${icon('arrow')}</a></p></div></section><section class="badges-grid" aria-label="Suas conquistas">${badges.map(b=>`<article class="badge-card ${b.earned?'earned':''}"><div class="badge-emblem">${icon(b.icon)}</div><h3>${b.title}</h3><p>${b.description}</p><span class="badge-status">${icon(b.earned?'check':'lock')}${b.earned?'Desbloqueada':'Em progresso'}</span></article>`).join('')}</section>`;
}
function render(){financeView?.destroy();financeView=null;const page=['financeiro','conquistas'].includes(location.hash.slice(1))?location.hash.slice(1):'jornada';document.querySelectorAll('[data-page]').forEach(el=>{el.classList.toggle('active',el.dataset.page===page);if(el.dataset.page===page)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});updateHeader();if(page==='financeiro'){main.innerHTML='';const content=document.createElement('div');main.append(content);financeView=mountFinance(content,{icon,toast});}else if(page==='conquistas')renderAchievements();else renderJourney();}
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
