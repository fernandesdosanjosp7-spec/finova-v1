import test from 'node:test';
import assert from 'node:assert/strict';
import { levels } from '../dist/questions.js';
import {
  emptyProgress,
  normalizeProgress,
  countLevel,
  isUnlocked,
  currentLevel,
  recordAnswer,
  streak,
  bestStreak
} from '../dist/progress.js';

const today = new Date(2026, 9, 21, 12);
const allQuestions = levels.flatMap(level => level.questions);
const unlocks = progress => levels.map((_, index) => isUnlocked(progress, levels, index));
const answerCorrectly = (progress, question, date = today) =>
  recordAnswer(progress, levels, question.id, question.answer, date);
const finishLevel = (progress, level) => level.questions.reduce(
  (state, question) => answerCorrectly(state, question).progress,
  progress
);

test('o banco contém 20 questões únicas em quatro níveis de cinco', () => {
  assert.equal(levels.length, 4);
  assert.equal(allQuestions.length, 20);
  assert.equal(new Set(allQuestions.map(question => question.id)).size, 20);
  for (const level of levels) {
    assert.equal(level.questions.length, 5);
    assert.match(level.reading.url, /^https:\/\/(www\.)?(bcb\.gov\.br|gov\.br)\//);
    for (const question of level.questions) {
      assert.equal(question.options.length, 4);
      assert.equal(new Set(question.options).size, 4);
      assert.ok(Number.isInteger(question.answer));
      assert.ok(question.answer >= 0 && question.answer < 4);
      assert.ok(question.prompt.trim().length > 0);
      assert.ok(question.explanation.trim().length > 0);
    }
  }
});

test('o início libera apenas o primeiro nível', () => {
  const progress = emptyProgress();
  assert.deepEqual(unlocks(progress), [true, false, false, false]);
  assert.equal(currentLevel(progress, levels).id, 1);
});

test('quatro acertos únicos mantêm o próximo nível bloqueado; o quinto libera só o seguinte', () => {
  let progress = emptyProgress();
  for (const question of levels[0].questions.slice(0, 4)) {
    progress = answerCorrectly(progress, question).progress;
    assert.deepEqual(unlocks(progress), [true, false, false, false]);
  }
  const result = answerCorrectly(progress, levels[0].questions[4]);
  assert.equal(result.earned, 10);
  assert.equal(countLevel(result.progress, levels[0]), 5);
  assert.deepEqual(unlocks(result.progress), [true, true, false, false]);
  assert.equal(currentLevel(result.progress, levels).id, 2);
});

test('resposta errada não avança, não rende XP e permite uma nova tentativa', () => {
  const progress = emptyProgress();
  const question = levels[0].questions[0];
  const wrong = recordAnswer(progress, levels, question.id, (question.answer + 1) % 4, today);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.earned, 0);
  assert.deepEqual(wrong.progress, emptyProgress());
  const retry = answerCorrectly(wrong.progress, question);
  assert.equal(retry.correct, true);
  assert.equal(retry.earned, 10);
  assert.equal(retry.progress.mastered.length, 1);
});

test('repetir cinco vezes a mesma resposta não conta como cinco acertos únicos', () => {
  let progress = emptyProgress();
  let xp = 0;
  for (let attempt = 0; attempt < 5; attempt++) {
    const result = answerCorrectly(progress, levels[0].questions[0]);
    progress = result.progress;
    xp += result.earned;
  }
  assert.equal(progress.mastered.length, 1);
  assert.equal(xp, 10);
  assert.deepEqual(unlocks(progress), [true, false, false, false]);
});

test('revisar um nível concluído não duplica XP ou progresso', () => {
  const progress = finishLevel(emptyProgress(), levels[0]);
  const revised = answerCorrectly(progress, levels[0].questions[0], new Date(2026, 9, 22, 12));
  assert.equal(revised.correct, true);
  assert.equal(revised.earned, 0);
  assert.equal(revised.progress.mastered.length, 5);
  assert.deepEqual(unlocks(revised.progress), [true, true, false, false]);
  assert.deepEqual(revised.progress.practiceDays, ['2026-10-21', '2026-10-22']);
});

test('acerto em questão de nível bloqueado ou inexistente não conta', () => {
  const progress = emptyProgress();
  for (const level of levels.slice(1)) {
    const result = answerCorrectly(progress, level.questions[0]);
    assert.equal(result.correct, false);
    assert.equal(result.earned, 0);
    assert.deepEqual(result.progress, emptyProgress());
  }
  const missing = recordAnswer(progress, levels, 'questao-inexistente', 0, today);
  assert.equal(missing.correct, false);
  assert.equal(missing.earned, 0);
  assert.deepEqual(missing.progress, emptyProgress());
});

test('os 20 acertos únicos concluem os quatro níveis e rendem 200 XP', () => {
  let progress = emptyProgress();
  let xp = 0;
  for (const [levelIndex, level] of levels.entries()) {
    for (const question of level.questions) {
      const result = answerCorrectly(progress, question);
      assert.equal(result.correct, true);
      progress = result.progress;
      xp += result.earned;
    }
    assert.equal(countLevel(progress, level), 5);
    assert.deepEqual(unlocks(progress), levels.map((_, index) => index <= levelIndex + 1));
  }
  assert.equal(progress.mastered.length, 20);
  assert.equal(xp, 200);
  assert.ok(levels.every(level => countLevel(progress, level) === 5));
  assert.deepEqual(progress.practiceDays, ['2026-10-21']);
});

test('registrar uma resposta preserva o estado anterior', () => {
  const progress = emptyProgress();
  answerCorrectly(progress, levels[0].questions[0]);
  assert.deepEqual(progress, { mastered: [], practiceDays: [] });
});

test('reidratar formatos inválidos resulta em progresso vazio', () => {
  for (const value of [null, undefined, 'texto', 99, [], { mastered: {}, practiceDays: false }]) {
    assert.deepEqual(normalizeProgress(value, levels), emptyProgress());
  }
});

test('reidratar remove IDs desconhecidos, duplicados e acertos de níveis ainda bloqueados', () => {
  const progress = normalizeProgress({
    mastered: ['q1', 'q1', 'q6', 'q11', 'q16', 'falsa', null],
    practiceDays: ['2026-10-21', '2026-10-21', 'invalida', 123]
  }, levels);
  assert.deepEqual(progress.mastered, ['q1']);
  assert.deepEqual(progress.practiceDays, ['2026-10-21']);
  assert.deepEqual(unlocks(progress), [true, false, false, false]);
});

test('reidratar preserva níveis completos e o progresso parcial do próximo', () => {
  const ids = [...levels[0].questions.map(question => question.id), 'q8', 'q6', 'q11'];
  const progress = normalizeProgress({ mastered: ids, practiceDays: [] }, levels);
  assert.deepEqual(progress.mastered, ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q8']);
  assert.deepEqual(unlocks(progress), [true, true, false, false]);
  assert.equal(currentLevel(progress, levels).id, 2);
});

test('reidratar descarta datas que não existem no calendário', () => {
  const progress = normalizeProgress({
    mastered: [],
    practiceDays: ['2026-99-99', '2026-02-30', '2026-00-01', '2024-02-29', '2026-10-21']
  }, levels);
  assert.deepEqual(progress.practiceDays, ['2024-02-29', '2026-10-21']);
});

test('a sequência conta os dias consecutivos até hoje e não duplica dias', () => {
  const progress = { mastered: [], practiceDays: ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-21'] };
  assert.equal(streak(progress, today), 3);
});

test('a sequência continua válida ontem, mas zera após um dia inteiro sem prática', () => {
  const progress = { mastered: [], practiceDays: ['2026-10-19', '2026-10-20'] };
  assert.equal(streak(progress, today), 2);
  assert.equal(streak(progress, new Date(2026, 9, 22, 12)), 0);
  assert.equal(streak(emptyProgress(), today), 0);
});

test('a sequência atravessa a virada de ano e interrompe na primeira lacuna', () => {
  const progress = { mastered: [], practiceDays: ['2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01'] };
  assert.equal(streak(progress, new Date(2027, 0, 1, 12)), 3);
});

test('uma conquista de três dias continua válida depois de uma pausa', () => {
  const progress = { mastered: [], practiceDays: ['2026-10-10', '2026-10-11', '2026-10-12'] };
  assert.equal(streak(progress, today), 0);
  assert.equal(bestStreak(progress), 3);
});

test('melhor sequência ignora duplicatas e datas inválidas', () => {
  assert.equal(bestStreak({ practiceDays: ['2026-99-99', '2026-10-11', '2026-10-10', '2026-10-11', '2026-10-15'] }), 2);
  assert.equal(bestStreak(emptyProgress()), 0);
});
