import {modules, stories, tutorFAQ, isModuleComplete, unlockedModuleIndex, academyProgress} from './academy-content.js';

const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const normalizeText = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function findTutorAnswer(question) {
  const normalized = normalizeText(String(question).slice(0, 300));
  const scored = tutorFAQ.map(topic => ({topic, score:topic.keywords.reduce((total, word) => total + Number(new RegExp(`(?:^|[^a-z])${word}(?:$|[^a-z])`).test(normalized)), 0)})).sort((a,b) => b.score-a.score);
  return scored[0]?.score ? scored[0].topic : null;
}

export function mountAcademy(container, {state, commit, award, toast, icon, view = 'modules', startModule = null}) {
  let activeModule = null;
  let lessonIndex = 0;
  let exerciseSelection = null;
  let quiz = null;
  let activeStory = null;
  let storyChoice = null;
  const chat = [];
  const learn = () => state.learning;
  const focusHeading = () => container.querySelector('[data-academy-focus]')?.focus({preventScroll:true});
  const heading = (eyebrow, title, description) => `<div class="academy-heading"><span class="academy-eyebrow">${eyebrow}</span><h2 data-academy-focus tabindex="-1">${title}</h2><p>${description}</p></div>`;
  const progress = (value, label) => `<div class="progress-track academy-progress" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}"><span style="width:${value}%"></span></div>`;
  const moduleCount = module => module.lessons.filter((_, i) => learn().lessons.includes(`${module.id}:${i}`)).length + Number(learn().exercises.includes(module.id)) + Number((learn().quizResults[module.id]?.score || 0) >= 3);
  const moduleLocked = index => index > unlockedModuleIndex(learn());
  function openModule(index) { if(moduleLocked(index)) return; activeModule = modules[index]; lessonIndex = 0; quiz = null; renderModule(); focusHeading(); }
  function returnOverview() { activeModule = null; quiz = null; render(); focusHeading(); }

  function renderModules() {
    const overall = academyProgress(learn());
    container.innerHTML = `${heading('SUA TRILHA DE APRENDIZAGEM', 'Um passo de cada vez.', 'Entenda o conceito, teste uma escolha e descubra o que aprendeu.')}<div class="academy-banner"><div><span class="badge">${icon('route')} SUA JORNADA</span><h3>Conhecimento que vira autonomia.</h3><p>Cinco módulos para tomar decisões com mais confiança.</p></div><div class="academy-overall"><strong>${overall.percent}%</strong><span>${overall.completed} de 5 módulos concluídos</span>${progress(overall.percent, 'Progresso geral da trilha')}</div></div><div class="academy-module-grid">${modules.map((module, index) => {
      const locked = moduleLocked(index), done = isModuleComplete(module, learn()), count = moduleCount(module);
      return `<article class="card academy-module ${locked?'academy-locked':''}"><div class="academy-module-top"><span class="academy-emblem academy-color-${index}">${icon(module.icon)}</span><span class="academy-module-number">0${index+1}</span></div><div class="academy-meta">${icon('clock')}${module.duration}<span>2 lições · 1 prática · 1 quiz</span></div><h3>${module.title}</h3><p>${module.description}</p><div class="academy-progress-label"><span>${done?'Módulo concluído':locked?'Próxima etapa':`${count} de 4 atividades`}</span><strong>${count*25}%</strong></div>${progress(count*25, module.title)}<button class="btn ${locked?'btn-secondary':'btn-primary'} academy-full" data-academy-module="${index}" ${locked?'disabled':''}>${icon(locked?'lock':done?'repeat':'arrow')} ${locked?`Conclua o módulo ${index}`:done?'Revisar módulo':'Explorar módulo'}</button></article>`;
    }).join('')}</div><p class="academy-footnote">${icon('shield')} Seu ritmo importa. Acerte pelo menos 3 das 4 questões do quiz e conclua as atividades para avançar.</p>`;
    container.querySelectorAll('[data-academy-module]').forEach(button => button.onclick = () => openModule(Number(button.dataset.academyModule)));
  }

  function renderModule() {
    const module = activeModule;
    const lesson = module.lessons[lessonIndex];
    const key = `${module.id}:${lessonIndex}`, done = learn().lessons.includes(key);
    const lessonsDone = module.lessons.every((_, i) => learn().lessons.includes(`${module.id}:${i}`));
    container.innerHTML = `<div class="academy-reader"><button class="academy-back" data-academy-back>${icon('chevron')} Voltar à trilha</button>${heading(`MÓDULO 0${modules.indexOf(module)+1} · ${module.duration.toUpperCase()}`, module.title, module.description)}<div class="academy-reader-layout"><nav class="card academy-lesson-menu" aria-label="Atividades do módulo">${module.lessons.map((item, i) => `<button class="${i===lessonIndex?'active':''}" data-academy-lesson="${i}" ${i===lessonIndex?'aria-current="step"':''}><span>${icon(learn().lessons.includes(`${module.id}:${i}`)?'check':'book')}</span><span><small>LIÇÃO 0${i+1}</small>${item.title}</span></button>`).join('')}<button data-academy-exercise ${lessonsDone?'':'disabled'}><span>${icon(learn().exercises.includes(module.id)?'check':'bolt')}</span><span><small>COLOQUE EM PRÁTICA</small>Uma escolha do dia a dia</span></button><button data-academy-quiz="${modules.indexOf(module)}"><span>${icon((learn().quizResults[module.id]?.score||0)>=3?'check':'award')}</span><span><small>AVALIAÇÃO</small>Quiz de 4 questões</span></button></nav><article class="card academy-lesson-content"><span class="academy-eyebrow">LIÇÃO ${lessonIndex+1} DE 2</span><h3>${lesson.title}</h3>${lesson.text.split('\n').map(paragraph => `<p>${paragraph}</p>`).join('')}<div class="academy-insight">${icon('bulb')}<span>${lessonIndex===0?'Observe uma decisão financeira do seu dia. Como esse conceito aparece nela?':'Pronto para experimentar? O próximo passo transforma a explicação em uma escolha.'}</span></div><div class="academy-reader-actions"><span class="muted">${done?'Lição concluída · recompensa já recebida':'+15 XP · +5 moedas virtuais'}</span><button class="btn btn-primary" data-academy-complete-lesson>${done?'Continuar':'Concluir leitura'} ${icon('arrow')}</button></div></article></div></div>`;
    container.querySelector('[data-academy-back]').onclick = returnOverview;
    container.querySelectorAll('[data-academy-lesson]').forEach(button => button.onclick = () => { lessonIndex=Number(button.dataset.academyLesson); renderModule(); });
    container.querySelector('[data-academy-complete-lesson]').onclick = () => {
      if(!learn().lessons.includes(key)) { commit(s => s.learning.lessons.push(key)); award(`lesson-${key}`, 15, 5, `Lição: ${lesson.title}`); }
      if(lessonIndex < module.lessons.length-1) { lessonIndex++; renderModule(); }
      else if(module.lessons.every((_,i) => learn().lessons.includes(`${module.id}:${i}`))) { exerciseSelection = null; renderExercise(); }
      else { lessonIndex=0; renderModule(); }
      focusHeading();
    };
    container.querySelector('[data-academy-exercise]').onclick = () => { exerciseSelection=null; renderExercise(); };
    bindQuizButtons();
  }

  function renderExercise() {
    const module=activeModule, exercise=module.exercise;
    const selected=exerciseSelection!==null, correct=exerciseSelection===exercise.answer;
    container.innerHTML = `<div class="academy-reader"><button class="academy-back" data-academy-back>${icon('chevron')} Voltar às lições</button>${heading('COLOQUE EM PRÁTICA', 'Uma escolha faz diferença.', `Atividade do módulo: ${module.title}`)}<article class="card academy-exercise"><span class="badge">${icon('bolt')} EXERCÍCIO PRÁTICO · +25 XP</span><h3>${exercise.prompt}</h3><div class="academy-options">${exercise.options.map((option, i) => `<button class="academy-option ${selected&&(i===exerciseSelection)?correct?'correct':'incorrect':''} ${selected&&i===exercise.answer?'academy-correct-answer':''}" data-academy-exercise-option="${i}" ${selected?'disabled':''}><span class="academy-option-letter">${String.fromCharCode(65+i)}</span><span>${option}</span>${selected&&i===exercise.answer?icon('check'):''}</button>`).join('')}</div><div aria-live="polite">${selected?`<div class="academy-feedback ${correct?'good':'attention'}"><strong>${icon(correct?'check':'bulb')}${correct?'Escolha bem planejada!':'Vamos observar as consequências.'}</strong><p>${exercise.explanation}</p></div>`:''}</div>${selected?`<div class="academy-reader-actions"><span class="muted">${correct?'Atividade concluída.':'Você pode praticar novamente.'}</span><button class="btn btn-primary" ${correct?`data-academy-quiz="${modules.indexOf(module)}"`:'data-academy-exercise-retry'}>${correct?'Ir para o quiz':'Tentar novamente'} ${icon('arrow')}</button></div>`:''}</article></div>`;
    container.querySelector('[data-academy-back]').onclick = renderModule;
    container.querySelectorAll('[data-academy-exercise-option]').forEach(button => button.onclick = () => {
      exerciseSelection=Number(button.dataset.academyExerciseOption);
      if(exerciseSelection===exercise.answer && !learn().exercises.includes(module.id)) { commit(s => s.learning.exercises.push(module.id)); award(`exercise-${module.id}`,25,10,`Prática: ${module.title}`); }
      renderExercise(); container.querySelector('[data-academy-exercise-retry], [data-academy-quiz]')?.focus({preventScroll:true});
    });
    const retry=container.querySelector('[data-academy-exercise-retry]');
    if(retry)retry.onclick = () => {exerciseSelection=null;renderExercise();};
    bindQuizButtons();
  }

  function renderQuizzes() {
    const done=modules.filter(module=>(learn().quizResults[module.id]?.score||0)>=3).length;
    container.innerHTML = `${heading('TESTE SEU CONHECIMENTO', 'Cada resposta ensina algo.', 'Quizzes curtos, explicações na hora e espaço para tentar de novo.')}<div class="academy-quiz-intro card"><span class="academy-emblem">${icon('award')}</span><div><h3>${done} de 5 quizzes concluídos</h3><p>Acerte pelo menos 3 questões para concluir um quiz. Cada novo acerto rende 10 XP.</p></div><a class="btn btn-secondary" href="#modulos">Ver minha trilha ${icon('arrow')}</a></div><div class="academy-module-grid">${modules.map((module,index)=>{const locked=moduleLocked(index),result=learn().quizResults[module.id];return `<article class="card academy-module"><div class="academy-module-top"><span class="academy-emblem academy-color-${index}">${icon(module.icon)}</span><span class="badge">4 questões</span></div><span class="academy-eyebrow">MÓDULO 0${index+1}</span><h3>${module.title}</h3><p>${module.description}</p><div class="academy-quiz-best">${result?`${icon(result.score>=3?'check':'repeat')} Melhor resultado: ${result.score}/4`: `${icon('clock')} Cerca de 4 minutos`}</div><button class="btn ${locked?'btn-secondary':'btn-primary'} academy-full" data-academy-quiz="${index}" ${locked?'disabled':''}>${icon(locked?'lock':'arrow')} ${locked?`Conclua o módulo ${index}`:result?'Refazer quiz':'Começar quiz'}</button></article>`;}).join('')}</div>`;
    bindQuizButtons();
  }

  function bindQuizButtons() {
    container.querySelectorAll('[data-academy-quiz]').forEach(button=>button.onclick=()=>{
      const index=Number(button.dataset.academyQuiz); if(moduleLocked(index))return;
      activeModule=modules[index]; quiz={module:activeModule,index:0,score:0,selected:null,newXP:0}; renderQuestion(); focusHeading();
    });
  }

  function renderQuestion() {
    const q=quiz.module.questions[quiz.index], answered=quiz.selected!==null, correct=quiz.selected===q.answer;
    container.innerHTML = `<div class="academy-reader academy-quiz-reader"><button class="academy-back" data-academy-quit>${icon('chevron')} Sair do quiz</button><div class="academy-question-header"><span class="badge">${icon(quiz.module.icon)} ${quiz.module.title}</span><span class="muted">Questão ${quiz.index+1} de 4</span></div>${progress(quiz.index*25,'Questões respondidas neste quiz')}<article class="card academy-question"><span class="academy-eyebrow">QUIZ · 10 XP POR NOVO ACERTO</span><h2 data-academy-focus tabindex="-1">${q.prompt}</h2><div class="academy-options">${q.options.map((option,index)=>`<button class="academy-option ${answered&&index===quiz.selected?correct?'correct':'incorrect':''} ${answered&&index===q.answer?'academy-correct-answer':''}" data-academy-option="${index}" ${answered?'disabled':''}><span class="academy-option-letter">${String.fromCharCode(65+index)}</span><span>${option}</span>${answered&&index===q.answer?icon('check'):''}</button>`).join('')}</div><div aria-live="polite">${answered?`<div class="academy-feedback ${correct?'good':'attention'}"><strong>${icon(correct?'check':'bulb')}${correct?'Isso mesmo!':'Mais uma oportunidade de aprender.'}</strong><p>${q.explanation}</p></div>`:''}</div><div class="academy-reader-actions"><span class="muted">${answered?`${quiz.score} ${quiz.score===1?'acerto':'acertos'} neste quiz`:'Escolha uma alternativa para ver a explicação.'}</span><button class="btn btn-primary" data-academy-next ${answered?'':'disabled'}>${quiz.index===3?'Ver resultado':'Próxima questão'} ${icon('arrow')}</button></div></article></div>`;
    container.querySelector('[data-academy-quit]').onclick=returnOverview;
    container.querySelectorAll('[data-academy-option]').forEach(button=>button.onclick=()=>{
      if(quiz.selected!==null)return;
      quiz.selected=Number(button.dataset.academyOption);
      if(quiz.selected===q.answer){quiz.score++;if(!learn().answers.includes(q.id)){commit(s=>s.learning.answers.push(q.id));if(award(`answer-${q.id}`,10,3,`Quiz: ${quiz.module.title}`))quiz.newXP+=10;}}
      renderQuestion();container.querySelector('[data-academy-next]').focus({preventScroll:true});
    });
    container.querySelector('[data-academy-next]').onclick=()=>{if(quiz.selected===null)return;if(quiz.index===3){finishQuiz();return;}quiz.index++;quiz.selected=null;renderQuestion();focusHeading();};
  }

  function finishQuiz() {
    const module=quiz.module, previous=learn().quizResults[module.id];
    if(!previous || quiz.score>=previous.score)commit(s=>s.learning.quizResults[module.id]={score:quiz.score,total:4,completedAt:new Date().toISOString()});
    const passed=quiz.score>=3, complete=isModuleComplete(module,learn()), moduleIndex=modules.indexOf(module);
    container.innerHTML=`<div class="academy-reader"><article class="card academy-result"><div class="academy-result-emblem ${passed?'good':''}">${icon(passed?'award':'bulb')}</div><span class="academy-eyebrow">QUIZ FINALIZADO</span><h2 data-academy-focus tabindex="-1">${passed?'Conhecimento que fica.':'Praticar faz parte.'}</h2><p>${passed?'Você atingiu a meta de pelo menos 3 acertos.':'Revise as explicações e tente novamente. A meta é acertar pelo menos 3 das 4 questões.'}</p><div class="academy-result-stats"><div><strong>${quiz.score}<small>/4</small></strong><span>acertos nesta tentativa</span></div><div><strong>+${quiz.newXP}</strong><span>XP em novos acertos</span></div></div><div class="academy-feedback ${complete?'good':'attention'}"><p>${complete?moduleIndex===4?'Você concluiu os cinco módulos da trilha. Leve esse aprendizado para o simulador!':'Módulo concluído! A próxima etapa da sua trilha está disponível.':passed?'Conclua também as duas lições e a prática para liberar o próximo módulo.':'O melhor resultado fica salvo. Rever uma questão não duplica as recompensas.'}</p></div><div class="academy-result-actions"><button class="btn btn-primary" data-academy-result-back>${complete?'Voltar à trilha':'Rever as lições'} ${icon('arrow')}</button><button class="btn btn-secondary" data-academy-quiz="${moduleIndex}">Refazer quiz ${icon('repeat')}</button></div></article></div>`;
    container.querySelector('[data-academy-result-back]').onclick=()=>{
      const destination=complete?'#modulos':`#modulos/${moduleIndex}`;
      if(location.hash!==destination){location.hash=destination;return;}
      if(complete){quiz=null;renderModules();}else {quiz=null;lessonIndex=0;renderModule();}focusHeading();
    };
    bindQuizButtons();focusHeading();
  }

  function renderStories() {
    if(activeStory){renderStory();return;}
    container.innerHTML = `${heading('ESCOLHAS QUE CONTAM', 'Qual caminho você escolheria?', 'Conheça três histórias. Compare alternativas e observe as consequências de cada decisão.')}<div class="story-grid">${stories.map((story,index)=>`<article class="card story-card"><div class="story-illustration story-illustration-${index}"><span class="story-avatar">${story.character.split(',')[0].slice(0,1)}</span><span class="story-art-icon">${icon(story.icon)}</span><span class="story-art-line"></span><span class="story-art-circle"></span></div><div class="story-card-content"><span class="academy-eyebrow">${story.character}</span><h3>${story.title}</h3><p>${story.description}</p><div class="story-meta"><span>${icon('clock')} 3 minutos</span><span>${learn().stories[story.id]?`${icon('check')} Explorada`:'+40 XP'}</span></div><button class="btn btn-primary academy-full" data-academy-story="${story.id}">${learn().stories[story.id]?'Revisitar história':'Explorar história'} ${icon('arrow')}</button></div></article>`).join('')}</div><div class="academy-insight academy-story-insight">${icon('bulb')}<span>Nem toda decisão tem uma resposta única. Compare os efeitos sobre as necessidades, os prazos e os objetivos de cada pessoa.</span></div>`;
    container.querySelectorAll('[data-academy-story]').forEach(button=>button.onclick=()=>{activeStory=stories.find(story=>story.id===button.dataset.academyStory);storyChoice=null;renderStory();focusHeading();});
  }

  function renderStory() {
    const story=activeStory, chosen=storyChoice!==null?story.choices[storyChoice]:null;
    container.innerHTML=`<div class="academy-reader"><button class="academy-back" data-story-back>${icon('chevron')} Todas as histórias</button>${heading(story.character.toUpperCase(),story.title,story.description)}<article class="card academy-story-reader"><div class="story-narrative"><span class="story-person">${story.character[0]}</span><p>${story.intro}</p></div><h3>Qual decisão você quer explorar?</h3><div class="academy-options">${story.choices.map((choice,index)=>`<button class="academy-option ${storyChoice===index?'selected':''}" data-story-choice="${index}" aria-pressed="${storyChoice===index}"><span class="academy-option-letter">${String.fromCharCode(65+index)}</span><span>${choice.title}</span></button>`).join('')}</div><div aria-live="polite">${chosen?`<div class="academy-feedback ${chosen.tone}"><strong>${icon('chart')} O que acontece depois</strong><p>${chosen.consequence}</p><strong>${icon('bulb')} O que essa escolha ensina</strong><p>${chosen.lesson}</p></div><div class="academy-reader-actions"><span class="muted">História explorada. Você pode comparar as outras escolhas.</span><a class="btn btn-primary" href="#simulador">Praticar no simulador ${icon('arrow')}</a></div>`:''}</div></article></div>`;
    container.querySelector('[data-story-back]').onclick=()=>{activeStory=null;storyChoice=null;renderStories();focusHeading();};
    container.querySelectorAll('[data-story-choice]').forEach(button=>button.onclick=()=>{
      storyChoice=Number(button.dataset.storyChoice);commit(s=>s.learning.stories[story.id]={choice:storyChoice,completedAt:new Date().toISOString()});award(`story-${story.id}`,40,15,`História: ${story.title}`);renderStory();container.querySelector(`[data-story-choice="${storyChoice}"]`).focus({preventScroll:true});
    });
  }

  function addTutorReply(question, topic) {
    chat.push({question,topic});if(chat.length>12)chat.shift();renderTutor();container.querySelector('#tutor-input').focus();container.querySelector('.tutor-log').scrollTop=container.querySelector('.tutor-log').scrollHeight;
  }

  function renderTutor() {
    container.innerHTML=`${heading('APRENDA CONVERSANDO', 'Uma dúvida? Vamos por partes.', 'Explicações simples e exemplos cotidianos para acompanhar seu aprendizado.')}<div class="tutor-layout"><section class="card tutor-chat" aria-labelledby="tutor-title"><div class="tutor-header"><span class="tutor-avatar">${icon('bulb')}</span><div><h3 id="tutor-title">Tutor FINOVA</h3><span><i></i> Respostas programadas · sem IA</span></div><span class="badge">Educativo</span></div><div class="tutor-log" role="log" aria-label="Conversa com o tutor" aria-live="polite" aria-relevant="additions"><div class="tutor-message tutor-answer"><span class="tutor-mini-avatar">${icon('bulb')}</span><div><p>Olá! Posso explicar orçamento, juros, inflação, crédito, reserva e outros conceitos. Escolha uma sugestão ou escreva sua pergunta.</p><p class="tutor-note">Minhas respostas vêm de um conteúdo previamente programado.</p></div></div>${chat.map(item=>`<div class="tutor-message tutor-question"><div><p>${escapeHTML(item.question)}</p></div></div><div class="tutor-message tutor-answer"><span class="tutor-mini-avatar">${icon('bulb')}</span><div><p>${item.topic?item.topic.answer:'Ainda não tenho uma resposta programada para essa pergunta. Posso ajudar com orçamento, reserva, juros, inflação, cartão, dívidas, consumo e investimentos. Escolha um desses assuntos nas sugestões.'}</p>${item.topic?`<a href="${item.topic.href}">${item.topic.related} ${icon('arrow')}</a>`:''}</div></div>`).join('')}</div><form class="tutor-form" data-tutor-form><label class="tutor-input-label" for="tutor-input">Qual conceito você quer entender?</label><div><input id="tutor-input" name="question" maxlength="300" required autocomplete="off" placeholder="Ex.: qual a diferença entre juros simples e compostos?"><button class="btn btn-primary" type="submit" aria-label="Enviar pergunta">${icon('arrow')}</button></div><span class="tutor-form-note">Use exemplos fictícios nas perguntas. A conversa fica apenas nesta tela.</span></form></section><aside class="tutor-topics"><div class="card"><span class="academy-eyebrow">POR ONDE COMEÇAR?</span><h3>Perguntas frequentes</h3><p class="muted">Toque em um assunto para explorar.</p><div>${tutorFAQ.map(topic=>`<button data-tutor-topic="${topic.id}">${topic.title}${icon('chevron')}</button>`).join('')}</div></div><div class="tutor-guide">${icon('book')}<h3>Aprender, praticar, conquistar.</h3><p>Transforme uma explicação em experiência. O simulador mostra o efeito de cada decisão.</p><a class="btn btn-secondary" href="#simulador">Ir para o simulador ${icon('arrow')}</a></div></aside></div>`;
    container.querySelector('[data-tutor-form]').onsubmit=event=>{event.preventDefault();const input=container.querySelector('#tutor-input'), question=input.value.trim();if(!question){input.setCustomValidity('Escreva uma pergunta.');input.reportValidity();input.oninput=()=>input.setCustomValidity('');return;}addTutorReply(question,findTutorAnswer(question));};
    container.querySelectorAll('[data-tutor-topic]').forEach(button=>button.onclick=()=>{const topic=tutorFAQ.find(item=>item.id===button.dataset.tutorTopic);addTutorReply(topic.title,topic);});
  }

  function render() { if(view==='quizzes')renderQuizzes();else if(view==='stories')renderStories();else if(view==='tutor')renderTutor();else renderModules(); }
  if(view==='modules'&&Number.isInteger(startModule)&&startModule>=0&&startModule<modules.length&&!moduleLocked(startModule))openModule(startModule);
  else render();
  return {destroy(){container.replaceChildren();}};
}
