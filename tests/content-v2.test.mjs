import test from 'node:test';
import assert from 'node:assert/strict';
import {modules, stories, tutorFAQ, isModuleComplete, unlockedModuleIndex, academyProgress} from '../dist/academy-content.js';
import {findTutorAnswer} from '../dist/academy.js';

const empty = () => ({lessons:[],exercises:[],answers:[],quizResults:{},stories:{}});
function finish(module,learning,score=3){learning.lessons.push(...module.lessons.map((_,i)=>`${module.id}:${i}`));learning.exercises.push(module.id);learning.quizResults[module.id]={score,total:4};}

test('trilha tem cinco módulos, vinte questões únicas e alternativas válidas',()=>{
  assert.equal(modules.length,5);
  const ids=modules.flatMap(module=>module.questions.map(q=>q.id));
  assert.equal(ids.length,20);assert.equal(new Set(ids).size,20);
  for(const module of modules){assert.equal(module.lessons.length,2);assert.equal(module.questions.length,4);for(const activity of [module.exercise,...module.questions]){assert.ok(activity.answer>=0&&activity.answer<activity.options.length);assert.ok(activity.explanation.length>30);}}
});

test('novo módulo só é liberado ao combinar leitura, prática e pelo menos três acertos',()=>{
  const learning=empty(), first=modules[0];
  assert.equal(unlockedModuleIndex(learning),0);
  learning.quizResults.steps={score:4,total:4};
  assert.equal(isModuleComplete(first,learning),false);assert.equal(unlockedModuleIndex(learning),0);
  learning.lessons=['steps:0','steps:1'];
  assert.equal(isModuleComplete(first,learning),false);
  learning.exercises=['steps'];learning.quizResults.steps.score=2;
  assert.equal(unlockedModuleIndex(learning),0);
  learning.quizResults.steps.score=3;
  assert.equal(isModuleComplete(first,learning),true);assert.equal(unlockedModuleIndex(learning),1);
  learning.quizResults.credit={score:4,total:4};
  assert.equal(unlockedModuleIndex(learning),1);
});

test('progresso inclui atividades e atinge 100% sem exigir quiz perfeito',()=>{
  const learning=empty();assert.deepEqual(academyProgress(learning),{completed:0,activities:0,total:20,percent:0});
  modules.forEach(module=>finish(module,learning));
  assert.deepEqual(academyProgress(learning),{completed:5,activities:20,total:20,percent:100});assert.equal(unlockedModuleIndex(learning),4);
});

test('tutor reconhece acentos e palavras completas e assume perguntas fora do roteiro',()=>{
  assert.equal(findTutorAnswer('O que é inflação?')?.id,'inflation');
  assert.equal(findTutorAnswer('Como negociar uma DÍVIDA?')?.id,'debt');
  assert.equal(findTutorAnswer('Qual é a diferença entre juros simples e compostos?')?.id,'interest');
  assert.equal(findTutorAnswer('Qual a previsão do tempo amanhã?'),null);
  assert.equal(findTutorAnswer('orcamentox'),null);
});

test('histórias oferecem consequências e tutor tem sugestões de navegação locais',()=>{
  assert.equal(stories.length,3);assert.equal(new Set(stories.map(s=>s.id)).size,3);
  for(const story of stories){assert.equal(story.choices.length,3);for(const choice of story.choices){assert.ok(choice.consequence.length>40);assert.ok(choice.lesson.length>40);}}
  for(const topic of tutorFAQ){assert.ok(topic.keywords.length);assert.ok(topic.href.startsWith('#'));}
});
