import assert from 'node:assert/strict';
import test from 'node:test';
import {
  answerSession, completeSession, createSession, emptyStudyState, getDailyCount, getDueQuestions,
  getStreak, getWrongQuestions, gradeAnswer, questionFingerprint, sessionStats, toggleBookmark, updateSession,
} from '../src/lib/engine';
import {
  exportBackup, loadCustomCatalog, loadStudyState, parseBackup, saveCustomCatalog, saveStudyState, STORAGE_KEYS,
} from '../src/lib/storage';
import type { Catalog, Question, QuizMode, QuizSession, StudyState } from '../src/lib/types';

const NOW = new Date(2026, 9, 24, 15).getTime();
const DAY = 86_400_000;
const q: Question = {
  id: 'accounting-101-q1', number: 1, prompt: 'Chọn hai đáp án đúng.',
  options: [{ id: 'A', text: 'Một' }, { id: 'B', text: 'Hai' }, { id: 'C', text: 'Ba' }],
  correctAnswers: ['A', 'C'], explanation: 'Cần chọn đầy đủ cả A và C.', tags: ['Tài sản'], status: 'verified',
};
const q2: Question = { ...q, id: 'accounting-101-q2', number: 2, correctAnswers: ['B'] };
const ambiguous: Question = { ...q, id: 'accounting-101-q3', number: 3, status: 'ambiguous', correctAnswers: [] };
const catalog: Catalog = {
  schemaVersion: 1, id: 'accounting', title: 'Nguyên lý kế toán', updatedAt: '2026-10-24T08:00:00.000Z',
  subjects: [{ id: 'nlkt', title: 'Nguyên lý kế toán', chapters: [{ id: 'general', title: 'Tổng hợp', sets: [{
    id: '101', title: 'Đề 101', timeLimitMinutes: 45, questions: [q, q2, ambiguous],
  }] }] }],
};

function session(mode: QuizMode = 'practice', questions = [q, q2], now = NOW): QuizSession {
  return createSession({ subjectId: 'nlkt', setId: '101', title: 'Đề 101', mode, questions, now, timeLimitMinutes: 45 });
}

function attempt(state: StudyState, selected: string[], now: number): StudyState {
  const answered = answerSession(state, session('practice', [q], now), q, selected, now);
  return completeSession(answered.state, answered.session, now + 1).state;
}

test('exam deadline is absolute, order survives serialization, ambiguous questions are excluded', () => {
  const exam = session('exam', [q2, ambiguous, q]);
  assert.deepEqual(exam.questionIds, [q2.id, q.id]);
  assert.equal(exam.excludedCount, 1);
  assert.equal(exam.deadline, NOW + 45 * 60_000);
  const reloaded = JSON.parse(JSON.stringify(exam)) as QuizSession;
  const expired = answerSession(emptyStudyState(), reloaded, q2, ['B'], NOW + 45 * 60_000);
  assert.deepEqual(expired.session.answers, {});
  assert.equal(reloaded.deadline, exam.deadline);
});

test('multi-select requires exact set, regardless of selection order', () => {
  assert.equal(gradeAnswer(q, ['C', 'A']), true);
  assert.equal(gradeAnswer(q, ['A']), false);
  assert.equal(gradeAnswer(q, ['A', 'B', 'C']), false);
  assert.equal(gradeAnswer(q, ['A', 'unknown']), false);
  assert.equal(gradeAnswer(ambiguous, []), false);
});

test('practice first answer cannot be changed or counted twice', () => {
  const first = answerSession(emptyStudyState(), session(), q, ['B'], NOW);
  const second = answerSession(first.state, first.session, q, ['A', 'C'], NOW + 1000);
  assert.strictEqual(second.state, first.state);
  assert.strictEqual(second.session, first.session);
  assert.equal(second.state.questionProgress[q.id].attempts, 1);
  assert.equal(second.session.answers[q.id].correct, false);
  assert.equal(getDailyCount(second.state, NOW), 1);
});

test('wrong queue clears only after two consecutive correct answers across sessions', () => {
  let state = attempt(emptyStudyState(), ['A'], NOW);
  assert.deepEqual(getWrongQuestions([q], state), [q]);
  assert.equal(getDueQuestions([q], state, NOW + 9 * 60_000).length, 0);
  assert.equal(getDueQuestions([q], state, NOW + 10 * 60_000).length, 1);
  state = attempt(state, ['A', 'C'], NOW + DAY);
  assert.equal(getWrongQuestions([q], state).length, 1);
  assert.equal(state.questionProgress[q.id].streak, 1);
  state = attempt(state, ['C', 'A'], NOW + 2 * DAY);
  assert.equal(getWrongQuestions([q], state).length, 0);
  assert.equal(state.questionProgress[q.id].nextReviewAt, NOW + 5 * DAY);
  state = attempt(state, ['B'], NOW + 3 * DAY);
  assert.equal(getWrongQuestions([q], state).length, 1);
});

test('exam drafts are revisable; progress and activity commit once after final submission', () => {
  const first = answerSession(emptyStudyState(), session('exam'), q, ['B'], NOW + 1000);
  assert.deepEqual(first.state.questionProgress, {});
  assert.equal(getDailyCount(first.state, NOW), 0);
  const revision = answerSession(first.state, first.session, q, ['A', 'C'], NOW + 2000);
  assert.equal(revision.session.answers[q.id].correct, true);
  assert.deepEqual(revision.state.questionProgress, {});
  const finished = completeSession(revision.state, revision.session, NOW + 3000);
  assert.equal(finished.state.questionProgress[q.id].correct, 1);
  assert.equal(finished.state.questionProgress[q.id].wrong, 0);
  assert.equal(getDailyCount(finished.state, NOW), 1);
  const repeat = completeSession(finished.state, revision.session, NOW + 4000);
  assert.deepEqual(repeat.state.questionProgress, finished.state.questionProgress);
  assert.equal(repeat.state.sessions.length, 1);
  assert.equal(getDailyCount(repeat.state, NOW), 1);
  assert.equal(repeat.session.completedAt, NOW + 3000);
});

test('clearing an exam selection removes its draft and does not create a wrong attempt on submission', () => {
  const first = answerSession(emptyStudyState(), session('exam'), q, ['A', 'C'], NOW + 1000);
  const cleared = answerSession(first.state, first.session, q, [], NOW + 2000);
  assert.equal(Object.hasOwn(cleared.session.answers, q.id), false);
  assert.equal(sessionStats(cleared.session).answered, 0);
  assert.equal(sessionStats(cleared.session).unanswered, 2);
  const finished = completeSession(cleared.state, cleared.session, NOW + 3000);
  assert.deepEqual(finished.state.questionProgress, {});
  assert.equal(getDailyCount(finished.state, NOW), 0);
  // An older saved draft with an empty selection must also remain unanswered.
  const legacy = { ...session('exam'), answers: { [q.id]: { selected: [], correct: false, at: NOW } } };
  const oldFinished = completeSession(emptyStudyState(), legacy, NOW + 3000);
  assert.equal(sessionStats(oldFinished.session).answered, 0);
  assert.deepEqual(oldFinished.state.questionProgress, {});
});

test('question fingerprints capture grading/content changes but ignore metadata and answer ordering', () => {
  const fingerprint = questionFingerprint(q);
  assert.equal(questionFingerprint({ ...q, tags: ['Khác'], number: 99, correctAnswers: ['C', 'A'] }), fingerprint);
  assert.notEqual(questionFingerprint({ ...q, prompt: 'Nội dung mới' }), fingerprint);
  assert.notEqual(questionFingerprint({ ...q, options: [...q.options].reverse() }), fingerprint);
  assert.notEqual(questionFingerprint({ ...q, correctAnswers: ['B'] }), fingerprint);
  assert.notEqual(questionFingerprint({ ...q, explanation: 'Giải thích mới' }), fingerprint);
  assert.notEqual(questionFingerprint({ ...q, status: 'corrected' }), fingerprint);
  const recorded = answerSession(emptyStudyState(), session(), q, ['A', 'C'], NOW);
  assert.deepEqual(recorded.session.answers[q.id].answerKey, ['A', 'C']);
  assert.equal(recorded.session.answers[q.id].questionFingerprint, fingerprint);
  assert.notStrictEqual(recorded.session.answers[q.id].answerKey, q.correctAnswers);
});

test('unanswered questions lower final score without fabricated progress records', () => {
  const first = answerSession(emptyStudyState(), session('exam'), q, ['A', 'C'], NOW);
  const result = completeSession(first.state, first.session, NOW + 1000);
  assert.deepEqual(sessionStats(result.session), { correct: 1, total: 2, answered: 1, unanswered: 1, percent: 50, score: 5 });
  assert.equal(result.state.questionProgress[q2.id], undefined);
  assert.equal(result.state.activeSession, null);
  const after = answerSession(result.state, result.session, q2, ['B'], NOW + 2000);
  assert.strictEqual(after.state, result.state);
});

test('ambiguous questions are reference only: exposure counts but score and progress do not', () => {
  const first = answerSession(emptyStudyState(), session('practice', [q, ambiguous]), ambiguous, ['A'], NOW);
  assert.equal(first.session.answers[ambiguous.id].scored, false);
  assert.equal(first.state.questionProgress[ambiguous.id], undefined);
  assert.equal(getDailyCount(first.state, NOW), 1);
  assert.deepEqual(sessionStats(first.session), { correct: 0, total: 1, answered: 0, unanswered: 1, percent: 0, score: 0 });
  const contaminated = {
    ...first.state, questionProgress: { [ambiguous.id]: { attempts: 1, correct: 0, wrong: 1, streak: 0, lastCorrect: false, lastAt: NOW, nextReviewAt: NOW } },
  };
  assert.equal(getWrongQuestions([ambiguous], contaminated).length, 0);
  assert.equal(getDueQuestions([ambiguous], contaminated, NOW).length, 0);
});

test('history is capped at 100 unique sessions and navigation is persisted', () => {
  let state = emptyStudyState();
  for (let index = 0; index < 105; index += 1) {
    state = completeSession(state, { ...session(), id: `s-${index}` }, NOW + index).state;
  }
  assert.equal(state.sessions.length, 100);
  assert.equal(state.sessions[0].id, 's-104');
  assert.equal(new Set(state.sessions.map(item => item.id)).size, 100);
  const navigated = { ...session(), index: 1, flagged: [q2.id] };
  assert.deepEqual(updateSession(state, navigated).activeSession, navigated);
});

test('streak uses device calendar dates and allows yesterday before today is studied', () => {
  const dateKey = (at: number) => {
    const date = new Date(at);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const state = { ...emptyStudyState(), activity: { [dateKey(NOW - DAY)]: 2, [dateKey(NOW - 2 * DAY)]: 4 } };
  assert.equal(getStreak(state, NOW), 2);
  assert.equal(getDailyCount(state, NOW), 0);
  assert.equal(getStreak(state, NOW + DAY), 0);
  const bookmarked = toggleBookmark(state, q.id);
  assert.deepEqual(bookmarked.bookmarks, [q.id]);
  assert.deepEqual(toggleBookmark(bookmarked, q.id).bookmarks, []);
});

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  failWrites = false;
  get length() { return this.data.size; }
  key(index: number) { return [...this.data.keys()][index] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { if (this.failWrites) throw new Error('QuotaExceededError'); this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
  clear() { this.data.clear(); }
}

function withStorage(run: (storage: MemoryStorage) => void): void {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  try { run(storage); } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
}

test('saved progress and active exam drafts reload without resetting their deadline', () => withStorage(() => {
  const draft = answerSession(emptyStudyState(), session('exam'), q, ['A'], NOW + 1000);
  const state = { ...draft.state, activeSession: { ...draft.session, index: 1, flagged: [q.id] } };
  saveStudyState(state);
  saveCustomCatalog(catalog);
  assert.deepEqual(loadStudyState(), state);
  const restoredCatalog = loadCustomCatalog();
  assert.deepEqual(restoredCatalog && JSON.parse(JSON.stringify(restoredCatalog)), JSON.parse(JSON.stringify(catalog)));
  const backup = parseBackup(exportBackup(catalog, state));
  assert.deepEqual(backup.state, state);
  assert.equal(backup.state.activeSession?.deadline, NOW + 45 * 60_000);
}));

test('provenance snapshots survive storage/backup roundtrip while legacy answers still load', () => withStorage(storage => {
  const answered = answerSession(emptyStudyState(), session(), q, ['A', 'C'], NOW);
  const finished = completeSession(answered.state, answered.session, NOW + 1000);
  saveStudyState(finished.state);
  const restored = loadStudyState();
  const record = restored.sessions[0].answers[q.id];
  assert.deepEqual(record.answerKey, ['A', 'C']);
  assert.equal(record.questionFingerprint, questionFingerprint(q));
  const backup = parseBackup(exportBackup(catalog, finished.state));
  assert.deepEqual(backup.state.sessions[0].answers[q.id], record);
  const legacy = JSON.parse(storage.getItem(STORAGE_KEYS.studyState)!);
  delete legacy.sessions[0].answers[q.id].answerKey;
  delete legacy.sessions[0].answers[q.id].questionFingerprint;
  storage.setItem(STORAGE_KEYS.studyState, JSON.stringify(legacy));
  assert.equal(loadStudyState().sessions[0].answers[q.id].correct, true);
  const malformed = JSON.parse(exportBackup(catalog, finished.state));
  malformed.state.sessions[0].answers[q.id].questionFingerprint = 'unvalidated';
  assert.throws(() => parseBackup(JSON.stringify(malformed)), /định dạng/);
}));

test('corrupt storage is not removed and failed quota writes preserve previous data', () => withStorage(storage => {
  storage.setItem(STORAGE_KEYS.studyState, '{broken');
  assert.deepEqual(loadStudyState(), emptyStudyState());
  assert.equal(storage.getItem(STORAGE_KEYS.studyState), '{broken');
  saveStudyState(emptyStudyState());
  const previous = storage.getItem(STORAGE_KEYS.studyState);
  storage.failWrites = true;
  assert.throws(() => saveStudyState({ ...emptyStudyState(), dailyGoal: 20 }), /Chưa lưu/);
  assert.equal(storage.getItem(STORAGE_KEYS.studyState), previous);
}));

test('invalid backups are rejected before any data is applied', () => withStorage(storage => {
  saveStudyState(emptyStudyState());
  const previous = storage.getItem(STORAGE_KEYS.studyState);
  const backup = JSON.parse(exportBackup(catalog, emptyStudyState()));
  backup.state.activity = { '2026-02-30': 1 };
  assert.throws(() => parseBackup(JSON.stringify(backup)), /định dạng/);
  backup.state = { ...emptyStudyState(), questionProgress: { bad: { attempts: 1, correct: 8, wrong: 0, streak: 8, lastCorrect: true, lastAt: NOW, nextReviewAt: NOW } } };
  assert.throws(() => parseBackup(JSON.stringify(backup)), /định dạng/);
  assert.throws(() => parseBackup('{"format":"nhip-hoc-backup","version":1,"__proto__":{}}'), /định dạng/);
  assert.equal(storage.getItem(STORAGE_KEYS.studyState), previous);
}));
