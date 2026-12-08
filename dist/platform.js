import {icon} from './platform-icons.js';
import {PLATFORM_KEY,emptyState,normalizeState,totals,addAward,dayKey,streakDays,dailyActivities,escapeHTML as esc} from './platform-store.js';
import {modules,isModuleComplete,unlockedModuleIndex,academyProgress} from './academy-content.js';
import {mountAcademy} from './academy.js';
import {mountSimulator} from './simulator.js';
import {mountFinance} from './finance.js';
import {mountInvestments} from './investments.js';

import {lifeMissions} from './life-engine.js';
import {mountTrail} from './trail.js';
import {sections as trailSections,nodes as trailNodes} from './trail-content.js';
import {missionProgress as trailMissions} from './trail-engine.js';

const main=document.querySelector('#main');
history.scrollRestoration='manual';
const growthArt=new URL('./growth-art.svg',import.meta.url).href;
const pages={aulas:'Módulos anteriores',modulos:'Minha jornada',simulador:'Simulador guiado',financeiro:'Planilha financeira',investir:'Aprender a investir'};
let state=emptyState(),storageAvailable=true,viewInstance=null,toastTimer;
try {
  const stored=localStorage.getItem(PLATFORM_KEY);
  if(stored)state=normalizeState(JSON.parse(stored));
  else {
    // Créditos da primeira versão permanecem registrados sem marcar atividades novas como concluídas.
    const legacy=JSON.parse(localStorage.getItem('flora-learning-v1')||'null');
    const count=Math.min(20,new Set(Array.isArray(legacy?.mastered)?legacy.mastered.filter(x=>typeof x==='string'):[]).size);
    if(count)addAward(state,'legacy-learning',count*10,0,'XP preservado da jornada anterior');
  }
}catch {storageAvailable=false;}

function toast(message) {
  const element=document.querySelector('#toast');
  element.textContent=message;element.classList.add('visible');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>element.classList.remove('visible'),4300);
}
function persist() {
  try{localStorage.setItem(PLATFORM_KEY,JSON.stringify(state));storageAvailable=true;}
  catch{storageAvailable=false;toast('O navegador não permitiu salvar. Exporte uma cópia do seu progresso pelo perfil.');}
}
function missions() {
  const simulator=state.simulator||{};
  const definitions=[
    {id:'save',title:'Seu primeiro R$ 500',description:'Acumule R$ 500 na poupança do simulador. Cada escolha aproxima você da meta.',icon:'coins',value:simulator.savings||0,target:50000,unit:'money',xp:80,coins:30,href:'#simulador',category:'Simulador'},
    {id:'reserve',title:'Um passo à frente',description:'Construa R$ 1.250 de reserva virtual: um mês das despesas essenciais deste cenário.',icon:'shield',value:simulator.reserve||0,target:125000,unit:'money',xp:120,coins:50,href:'#simulador',category:'Simulador'},
    {id:'wants',title:'Necessidade ou vontade?',description:'Identifique um gasto que pode esperar na atividade prática do primeiro módulo.',icon:'bulb',value:Number(state.learning.exercises.includes('steps')),target:1,xp:40,coins:15,href:'#modulos/0',category:'Aprendizado'},
    {id:'budget',title:'Tudo sob controle',description:'Organize receitas e despesas e acerte a atividade de orçamento do módulo 2.',icon:'wallet',value:Number(state.learning.exercises.includes('organization')),target:1,xp:60,coins:20,href:'#modulos/1',category:'Aprendizado'},
    {id:'compare',title:'O preço da escolha',description:'Compare uma compra à vista e parcelada na história “A parcela é só o começo”. Leia a consequência da sua decisão.',icon:'chart',value:Number(Boolean(state.learning.stories.installments)),target:1,xp:50,coins:20,href:'#historias',category:'Aprendizado'},
    {id:'debt',title:'Uma saída do vermelho',description:'Escolha uma estratégia para enfrentar dívidas no exercício do módulo 3.',icon:'checkcircle',value:Number(state.learning.exercises.includes('credit')),target:1,xp:70,coins:25,href:'#modulos/2',category:'Aprendizado'}
  ];
  definitions.push(...trailMissions(state).map(m=>({...m,value:m.count,description:'Conclua etapas da sua jornada. A recompensa é automática.',icon:'route',href:'#modulos',category:'Jornada',source:'trail',complete:!!state.awards[`trail-${m.id}`]})));
  return definitions.map(m=>({...m,complete:m.complete||m.value>=m.target||Object.hasOwn(state.awards,`mission-${m.id}`),percent:Math.min(100,Math.round(m.value/m.target*100))}));
}
function checkMissions() {
  const earned=[];
  for(const mission of missions())if(!mission.source&&mission.value>=mission.target&&addAward(state,`mission-${mission.id}`,mission.xp,mission.coins,`Missão: ${mission.title}`))earned.push(mission.title);
  return earned;
}
function commit(change) {if(typeof change==='function')change(state);const earned=checkMissions();persist();updateHeader();if(earned.length)toast(`Missão concluída: ${earned.join(', ')}! Recompensa adicionada.`);}
function award(id,xp,coins,label) {
  const fresh=addAward(state,id,xp,coins,label);
  if(fresh){const earned=checkMissions();persist();updateHeader();toast(`${label} · +${xp} XP · +${coins} moedas${earned.length?' · Missão concluída!':''}`);}
  return fresh;
}
function updateHeader() {
  const result=totals(state);
  document.querySelectorAll('[data-total-xp]').forEach(el=>el.textContent=result.xp.toLocaleString('pt-BR'));
  document.querySelectorAll('[data-coins]').forEach(el=>el.textContent=result.coins.toLocaleString('pt-BR'));
  document.querySelectorAll('[data-level]').forEach(el=>el.textContent=result.level);
  document.querySelectorAll('[data-streak]').forEach(el=>el.textContent=streakDays(state));
  document.querySelector('#profile-button').textContent=state.profile.name.slice(0,2).toUpperCase();
  document.querySelector('#profile-button').setAttribute('aria-label',`Editar perfil de ${state.profile.name}`);
  document.querySelector('#notification-dot').hidden=Object.keys(state.awards).length===0;
}
const money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(cents/100);
const progress=(percent,label)=>`<div class="progress-track" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div>`;
function pageHeading(title,description,eyebrow='') {
  return `<div class="page-heading"><div>${eyebrow?`<span class="eyebrow">${eyebrow}</span>`:''}<h1>${title}</h1><p>${description}</p></div><span class="date-label">${icon('sun')} ${new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long'}).format(new Date())}</span></div>`;
}
function modulePercent(module) {
  return (module.lessons.filter((_,i)=>state.learning.lessons.includes(`${module.id}:${i}`)).length+Number(state.learning.exercises.includes(module.id))+Number((state.learning.quizResults[module.id]?.score||0)>=3))*25;
}
function miniMission(m) {
  return `<a class="mission-mini" href="${m.href}"><span class="mission-mini-icon">${icon(m.complete?'check':m.icon)}</span><div class="mission-mini-copy"><h3>${m.title}</h3><p>${m.complete?'Missão conquistada':m.unit==='money'?`Acumule ${money(m.target)} virtuais no simulador`:'Uma decisão prática para evoluir'}</p>${progress(m.complete?100:m.percent,m.title)}<div class="mission-mini-footer"><span>${m.complete?'Concluída':m.unit==='money'?`${money(m.value)} / ${money(m.target)}`:'Pronta para começar'}</span><strong>+${m.xp} XP</strong></div></div></a>`;
}
function renderDashboard() {
  const result=totals(state),overall={percent:Math.round(Object.keys(state.trail.results).length/trailNodes.length*100)};
  const greeting=state.profile.name==='Estudante'?'Olá, estudante':`Olá, ${esc(state.profile.name)}`;
  const resume='#modulos';
  const learning=`<a class="simple-entry simple-entry-learn" href="#modulos"><span class="simple-entry-icon">${icon('book')}</span><h2>Aprender</h2><p>Conceitos e atividades no seu ritmo.</p><span class="simple-entry-action">Ver módulos ${icon('arrow')}</span></a>`;
  main.innerHTML=`<section class="home-simple" aria-labelledby="home-title"><div class="simple-greeting"><div><h1 id="home-title">${greeting}.</h1><p>Aprender, praticar e conquistar.</p></div><a class="btn btn-primary" href="${resume}">Continuar ${icon('arrow')}</a></div><div class="simple-entries">${learning}</div><div class="simple-progress-wrap"><dl class="simple-progress"><div><dt>Experiência</dt><dd>${result.xp.toLocaleString('pt-BR')} <span>XP</span></dd></div><div><dt>Nível</dt><dd>${result.level}</dd></div><div><dt>Estudos</dt><dd>${overall.percent}<span>%</span></dd>${progress(overall.percent,'Progresso dos estudos')}</div></dl></div></section>`;
}
function levelName(level) {return ['Explorador','Aprendiz','Estrategista','Planejador','Visionário'][Math.min(4,level-1)];}
function renderMissions(filter='Todas') {
  const list=missions(),shown=list.filter(m=>filter==='Todas'||(filter==='Concluídas'?m.complete:!m.complete));
  main.innerHTML=`${pageHeading('Pequenos desafios. Grandes avanços.','Coloque o conhecimento em prática e desbloqueie suas recompensas.','SUAS MISSÕES')}<div class="info-strip">${icon('target')}<p><strong>${list.filter(m=>m.complete).length} de ${list.length} missões conquistadas.</strong> As metas são verificadas pelas suas atividades. XP e moedas são adicionados automaticamente ao concluir.</p></div><div class="section-tabs" aria-label="Filtrar missões">${['Todas','Em andamento','Concluídas'].map(f=>`<button class="btn btn-secondary" data-mission-filter="${f}" aria-pressed="${f===filter}">${f}</button>`).join('')}</div><section class="mission-grid" aria-label="Lista de missões">${shown.length?shown.map(m=>`<article class="card mission-card ${m.complete?'complete':''}"><div class="mission-card-top"><span class="module-symbol ${m.complete?'tone-1':''}">${icon(m.complete?'checkcircle':m.icon)}</span><span class="badge ${m.complete?'green':''}">${m.complete?'CONQUISTADA':m.category.toUpperCase()}</span></div><h2>${m.title}</h2><p>${m.description}</p><div class="progress-caption"><span>${m.complete?'Objetivo alcançado':m.unit==='money'?`${money(m.value)} de ${money(m.target)}`:'Conclua a atividade indicada'}</span><strong>${m.complete?100:m.percent}%</strong></div>${progress(m.complete?100:m.percent,m.title)}<div class="mission-card-footer"><span class="mission-reward">${icon('bolt')} ${m.xp} XP <span>·</span> ${icon('coins')} ${m.coins}</span><a class="btn ${m.complete?'btn-green':'btn-secondary'}" href="${m.href}">${m.complete?'Praticar de novo':'Ir para atividade'} ${icon('arrow')}</a></div></article>`).join(''):'<div class="card empty-state">'+icon('seed')+'<p>Suas próximas conquistas estão a uma atividade de distância.</p></div>'}</section>`;
  main.querySelectorAll('[data-mission-filter]').forEach(button=>button.onclick=()=>renderMissions(button.dataset.missionFilter));
}
function badges() {
  return [
    ...trailSections.flatMap((section,s)=>section.units.map((unit,u)=>({id:`trail-${s}-${u}`,title:unit.title,description:`Conclua o desafio da unidade ${u+1} da seção ${s+1}.`,icon:section.icon,earned:!!state.awards[`trail-medal-s${s}u${u}`]}))),
    {id:'first',title:'O primeiro passo',description:'Conclua sua primeira atividade e ganhe XP.',icon:'seed',earned:Object.keys(state.awards).some(id=>!id.startsWith('legacy-'))},
    {id:'basics',title:'Uma nova perspectiva',description:'Conclua o módulo Primeiros passos.',icon:'bulb',earned:isModuleComplete(modules[0],state.learning)},
    {id:'saver',title:'De olho no amanhã',description:'Conquiste a missão de poupar R$ 500 virtuais.',icon:'coins',earned:Object.hasOwn(state.awards,'mission-save')},
    {id:'protected',title:'Preparado para imprevistos',description:'Conquiste sua primeira reserva no simulador.',icon:'shield',earned:Object.hasOwn(state.awards,'mission-reserve')},
    {id:'month',title:'Na vida real (quase)',description:'Conclua um mês no simulador de vida.',icon:'wallet',earned:(state.simulator?.monthsCompleted||0)>=1},
    {id:'story',title:'Cada escolha ensina',description:'Explore as três histórias financeiras.',icon:'route',earned:['first-salary','installments','debt-plan'].every(id=>Boolean(state.learning.stories[id]))},
    {id:'streak',title:'Constância transforma',description:'Pratique por três dias consecutivos.',icon:'fire',earned:bestStreak()>=3},
    {id:'journey',title:'Futuro em construção',description:'Conclua os cinco módulos da jornada.',icon:'trophy',earned:modules.every(m=>isModuleComplete(m,state.learning))},
    {id:'life-budget',title:'Minha vida tem um plano',description:'Organize o primeiro orçamento no FINOVA LIFE.',icon:'home',earned:Object.hasOwn(state.awards,'life-mission-budget')},
    {id:'life-reserve',title:'Uma cidade de possibilidades',description:'Construa a reserva da missão FINOVA LIFE.',icon:'shield',earned:Object.hasOwn(state.awards,'life-mission-reserve')},
    {id:'life-credit',title:'A conta além da parcela',description:'Compare duas propostas de crédito no FINOVA LIFE.',icon:'chart',earned:Object.hasOwn(state.awards,'life-mission-credit')},
    {id:'life-six',title:'Seis capítulos de aprendizado',description:'Conclua seis meses de planejamento na cidade.',icon:'globe',earned:Object.hasOwn(state.awards,'life-mission-six-months')},
    {id:'life-wants',title:'Um carrinho consciente',description:'Identifique os extras de uma compra no FINOVA LIFE.',icon:'coins',earned:Object.hasOwn(state.awards,'life-mission-wants')},
    {id:'life-compound',title:'Os juros entram na história',description:'Conclua a atividade LIFE sobre juros compostos.',icon:'book',earned:Object.hasOwn(state.awards,'life-mission-compound')}
  ];
}
function bestStreak() {
  const days=[...new Set(state.practiceDays)].sort();let best=0,count=0,previous=0;
  for(const day of days){const stamp=Date.parse(day+'T12:00:00Z');count=stamp-previous===86400000?count+1:1;best=Math.max(best,count);previous=stamp;}return best;
}
function activityMarkup(limit=12) {
  const entries=Object.entries(state.awards).sort((a,b)=>b[1].at.localeCompare(a[1].at)).slice(0,limit);
  return entries.length?`<ul class="activity-list">${entries.map(([id,reward])=>`<li class="activity-row"><span class="stat-icon ${id.startsWith('mission-')?'green':''}">${icon(id.startsWith('mission-')?'target':'check')}</span><div><strong>${esc(reward.label)}</strong><small>${Number.isFinite(Date.parse(reward.at))?new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(reward.at)):'Atividade salva'}</small></div><span>+${reward.xp} XP · +${reward.coins} ${icon('coins')}</span></li>`).join('')}</ul>`:`<div class="empty-state">${icon('seed')}<p>Sua história começa com o primeiro passo.<br>Conclua uma atividade para registrar sua evolução.</p></div>`;
}
function renderAchievements() {
  const list=badges(),count=list.filter(b=>b.earned).length;
  main.innerHTML=`${pageHeading('Cada conquista conta uma história.','Acompanhe o que você já aprendeu e descubra seus próximos desafios.','SUA EVOLUÇÃO')}<section class="card achievement-hero"><span class="achievement-large">${icon('trophy')}</span><div><h2>${count} de ${list.length} medalhas conquistadas</h2><p>Seu esforço é o que importa. Cada atividade acrescenta um novo aprendizado.</p></div></section><section class="badges-grid" aria-label="Medalhas">${list.map(b=>`<article class="card achievement-card ${b.earned?'earned':''}"><div class="achievement-medal">${icon(b.icon)}</div><h3>${b.title}</h3><p>${b.description}</p><span class="badge ${b.earned?'gold':'gray'}">${icon(b.earned?'check':'lock')} ${b.earned?'DESBLOQUEADA':'EM CONSTRUÇÃO'}</span></article>`).join('')}</section><section class="card activity-card"><div class="section-header"><h2>Seu caminho até aqui</h2><span class="badge">${Object.keys(state.awards).length} registros</span></div>${activityMarkup(20)}</section>`;
}
function renderRanking() {
  const result=totals(state);
  const students=[{name:'Marina Costa',xp:1480,level:6,badges:7,color:'#e8edfd'},{name:'Gabriel Lima',xp:1250,level:6,badges:6,color:'#e4f4ed'},{name:'Beatriz Santos',xp:960,level:4,badges:5,color:'#fff0e3'},{name:'Lucas Oliveira',xp:720,level:3,badges:4,color:'#eeebf8'},{name:'Ana Souza',xp:480,level:2,badges:3,color:'#e5f3f7'},{name:state.profile.name,xp:result.xp,level:result.level,badges:badges().filter(b=>b.earned).length,you:true}].sort((a,b)=>b.xp-a.xp);
  main.innerHTML=`${pageHeading('Cada pessoa tem o seu ritmo.','Uma comunidade para inspirar, com espaço para a sua própria evolução.','JUNTOS, MAIS LONGE')}<div class="info-strip">${icon('users')}<p><strong>Ranking demonstrativo.</strong> Os colegas e seus resultados são fictícios. A sua linha mostra o progresso salvo neste navegador.</p></div><div class="ranking-layout"><section class="ranking-table-wrap"><table class="ranking-table"><caption class="sr-only">Ranking demonstrativo: posição, estudante, nível, XP e medalhas</caption><thead><tr><th scope="col">POSIÇÃO</th><th scope="col">ESTUDANTE</th><th scope="col">NÍVEL</th><th scope="col">XP</th><th scope="col">MEDALHAS</th></tr></thead><tbody>${students.map((s,i)=>`<tr class="${s.you?'your-row':''}"><td class="rank-position ${i<3?'podium':''}">${String(i+1).padStart(2,'0')}</td><td><div class="rank-profile"><span class="rank-avatar" style="background:${s.color||'#d9e8ff'}">${esc(s.name.split(' ').map(n=>n[0]).slice(0,2).join('').toUpperCase())}</span><div><strong>${esc(s.name)} ${s.you?'<span class="badge">VOCÊ</span>':''}</strong><small>${s.you?'Sua jornada, suas conquistas':'Perfil fictício'}</small></div></div></td><td>${s.level}</td><td class="rank-xp">${s.xp.toLocaleString('pt-BR')}</td><td>${s.badges} ${icon('award')}</td></tr>`).join('')}</tbody></table></section><aside class="card community-side"><span class="module-symbol tone-1">${icon('heart')}</span><h2>Compare seu hoje com o seu ontem.</h2><p>XP celebra a sua prática. Ele não mede o seu valor nem define quanto você pode aprender.</p><a href="#modulos" class="btn btn-primary">Dar meu próximo passo ${icon('arrow')}</a><div class="community-stat"><span>Sua experiência</span><strong>${result.xp} XP</strong></div><div class="community-stat"><span>Conquistas desbloqueadas</span><strong>${badges().filter(b=>b.earned).length}</strong></div></aside></div>`;
}
function sourcesMarkup() {
  return `<details class="sources-details"><summary>Fontes educativas e materiais para aprofundar</summary><a href="https://www.bcb.gov.br/pre/pef/port/caderno_cidadania_financeira.pdf" target="_blank" rel="noopener noreferrer">Banco Central · Caderno de Educação Financeira ${icon('arrow-up-right')}</a><a href="https://www.gov.br/investidor/pt-br/investir/antes-de-investir/defina-seus-objetivos/emergencias-e-aposentadoria" target="_blank" rel="noopener noreferrer">CVM · Reserva de emergência ${icon('arrow-up-right')}</a><a href="https://www.gov.br/investidor/pt-br/investir/antes-de-investir/entenda-as-caracteristicas-dos-investimentos/risco-e-a-relacao-risco-x-retorno" target="_blank" rel="noopener noreferrer">CVM · Risco e retorno ${icon('arrow-up-right')}</a><p>Os valores e as taxas das atividades são hipóteses educativas. Moedas e saldos virtuais não podem ser convertidos em dinheiro.</p></details>`;
}
function render({focus=false}={}) {
  viewInstance?.destroy?.();viewInstance=null;
  const [requested,index]=location.hash.slice(1).split('/');
  const page=Object.hasOwn(pages,requested)?requested:'modulos';
  document.title=`${pages[page]} · FINOVA`;
  document.querySelector('#current-page').textContent=pages[page];
  document.querySelectorAll('[data-page]').forEach(link=>{const active=link.dataset.page===page;link.classList.toggle('active',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
  const activeLink=document.querySelector('.bottom-navigation a.active');
  if(activeLink){const rail=activeLink.parentElement;rail.scrollTo({left:activeLink.offsetLeft-(rail.clientWidth-activeLink.offsetWidth)/2,behavior:'instant'});}
  if(page==='modulos'){
    main.innerHTML='';const host=document.createElement('div');main.append(host);
    viewInstance=mountTrail(host,{state,commit,icon});
  }
  else if(page==='aulas'){
    const descriptions={modulos:['Sua jornada para novas possibilidades.','Cinco módulos para aprender, experimentar e conquistar.'],historias:['Uma história. Diferentes caminhos.','Descubra o que muda quando você muda uma decisão.'],tutor:['Uma conversa que esclarece.','Conceitos financeiros simples, com exemplos do dia a dia.']};
    main.innerHTML=pageHeading(...descriptions[page==='aulas'?'modulos':page]);const host=document.createElement('div');main.append(host);
    viewInstance=mountAcademy(host,{state,commit,award,toast,icon,view:'modules',startModule:index!==undefined?Number(index):undefined});
    main.insertAdjacentHTML('beforeend',sourcesMarkup());
    if(page==='modulos')main.insertAdjacentHTML('beforeend',`<div class="legacy-grid"><a href="#financeiro" class="card"><span class="module-symbol tone-1">${icon('wallet')}</span><div><h3>Meu dinheiro, na prática</h3><p>Seu controle financeiro, com receitas, despesas e exportação CSV.</p></div>${icon('arrow')}</a><a href="#investir" class="card"><span class="module-symbol">${icon('chart')}</span><div><h3>Explore os investimentos</h3><p>Compare possibilidades e simule o efeito dos seus aportes.</p></div>${icon('arrow')}</a></div>`);
  }else if(page==='simulador'){
    main.innerHTML=pageHeading('Sua vida financeira começa aqui.','Um salário virtual. Escolhas reais de aprendizado. Tudo no seu ritmo.');
    const host=document.createElement('div');main.append(host);viewInstance=mountSimulator(host,{state,commit,award,toast,icon});main.insertAdjacentHTML('beforeend',sourcesMarkup());
  }else{
    main.innerHTML=page==='investir'?pageHeading('Aprender a investir.','Entenda as possibilidades, compare e teste suas hipóteses.'):'';
    const host=document.createElement('div');host.className=page==='investir'?'legacy-investments':'';main.append(host);
    viewInstance=page==='financeiro'?mountFinance(host,{toast,award,getAwards:()=>state.awards}):mountInvestments(host,{toast});
  }
  if(!storageAvailable)main.insertAdjacentHTML('afterbegin','<div class="storage-warning" role="status">O armazenamento do navegador está indisponível. Use o perfil para exportar uma cópia do progresso desta sessão.</div>');
  updateHeader();if(focus)main.focus({preventScroll:true});
}

function dialogHeader(id,title) {return `<div class="dialog-header"><h2 id="${id}">${title}</h2><button class="icon-btn" data-close-dialog aria-label="Fechar">${icon('close')}</button></div>`;}
function openDialog(dialog) {dialog.querySelector('[data-close-dialog]')?.addEventListener('click',()=>dialog.close());if(!dialog.open)dialog.showModal();}
function openProfile() {
  const dialog=document.querySelector('#profile-dialog');
  dialog.innerHTML=`${dialogHeader('profile-title','Sua jornada, do seu jeito.')}<p>Personalize seu espaço e escolha uma meta que caiba no seu dia.</p><form class="profile-form" id="profile-form"><label>Como podemos chamar você?<input name="name" value="${esc(state.profile.name)}" maxlength="32" required autocomplete="given-name"></label><label>Sua meta diária<select name="goal">${[1,3,5].map(n=>`<option value="${n}" ${state.profile.goal===n?'selected':''}>${n} ${n===1?'atividade':'atividades'} por dia</option>`).join('')}</select></label><button class="btn btn-primary" type="submit">Salvar meu perfil ${icon('check')}</button></form><div class="profile-settings"><h3>Seu progresso fica com você</h3><p>Os dados ficam neste navegador e neste endereço. Exporte uma cópia para levar seu progresso para outro navegador. Não há cadastro nem sincronização com servidor.</p><div class="profile-data-buttons"><button class="btn btn-secondary" data-export>${icon('download')} Exportar progresso</button><button class="btn btn-secondary" data-import>${icon('upload')} Importar cópia</button></div><button class="danger-link" data-reset>Recomeçar meu progresso de aprendizagem</button></div>`;
  dialog.querySelector('#profile-form').onsubmit=event=>{event.preventDefault();const data=new FormData(event.currentTarget),name=String(data.get('name')).trim();if(!name){event.currentTarget.elements.name.setCustomValidity('Digite seu nome.');event.currentTarget.elements.name.reportValidity();return;}commit(s=>{s.profile.name=name.slice(0,32);s.profile.goal=Number(data.get('goal'));});dialog.close();render();toast('Perfil atualizado. Vamos no seu ritmo.');};
  dialog.querySelector('[name=name]').oninput=event=>event.target.setCustomValidity('');
  dialog.querySelector('[data-export]').onclick=exportProgress;
  dialog.querySelector('[data-import]').onclick=()=>document.querySelector('#import-file').click();
  dialog.querySelector('[data-reset]').onclick=()=>{dialog.close();confirmAction('Começar uma nova jornada?','Isso remove o progresso dos módulos, moedas, missões, simulador guiado e personagem FINOVA LIFE deste navegador. Seus lançamentos de Meu dinheiro e os registros da versão anterior serão preservados.',()=>{state=emptyState();persist();render();toast('Uma nova jornada está pronta para você.');},'Recomeçar');};
  openDialog(dialog);
}
function confirmAction(title,message,action,label='Confirmar') {
  const dialog=document.querySelector('#confirm-dialog');dialog.innerHTML=`${dialogHeader('confirm-title',title)}<p>${esc(message)}</p><div class="confirm-actions"><button class="btn btn-secondary" data-cancel>Cancelar</button><button class="btn btn-primary" data-confirm>${label}</button></div>`;
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.querySelector('[data-confirm]').onclick=()=>{dialog.close();action();};openDialog(dialog);
}
function exportProgress() {
  const blob=new Blob([JSON.stringify({format:'finova-backup',version:2,exportedAt:new Date().toISOString(),state},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=`finova-progresso-${dayKey()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Cópia do aprendizado exportada. Os lançamentos financeiros têm exportação CSV própria.');
}
document.querySelector('#import-file').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{
    if(file.size>2000000)throw Error('Arquivo grande demais. Use uma cópia de até 2 MB.');
    const parsed=JSON.parse(await file.text());if(parsed.format!=='finova-backup'||parsed.version!==2||!parsed.state||parsed.state.version!==2)throw Error('Escolha uma cópia de progresso FINOVA versão 2.');
    const imported=normalizeState(parsed.state);document.querySelector('#profile-dialog').close();
    confirmAction('Restaurar esta cópia?',`A cópia de ${imported.profile.name} contém ${totals(imported).xp} XP. Ela substituirá o progresso de aprendizagem, do simulador e do personagem FINOVA LIFE deste navegador.`,()=>{state=imported;commit();render();toast('Progresso restaurado. Sua jornada continua.');},'Restaurar cópia');
  }catch(error){toast(error instanceof SyntaxError?'Este arquivo não é um JSON válido. Escolha uma cópia FINOVA.':error.message);}
};
function openActivity() {
  const dialog=document.querySelector('#activity-dialog');dialog.innerHTML=`${dialogHeader('activity-title','Suas últimas conquistas')}<p>Um registro de cada passo que você deu.</p>${activityMarkup(25)}`;openDialog(dialog);document.querySelector('#notification-dot').hidden=true;
}
document.querySelector('#profile-button').onclick=openProfile;
document.querySelector('#activity-button').onclick=openActivity;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
window.addEventListener('hashchange',()=>{window.scrollTo({top:0,behavior:'instant'});render({focus:true});});
window.addEventListener('storage',event=>{if(event.key!==PLATFORM_KEY)return;try{state=normalizeState(JSON.parse(event.newValue));render();toast('Progresso atualizado a partir de outra aba.');}catch{}});
checkMissions();render();
