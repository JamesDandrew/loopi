import type { Question, QuizMode, QuizSession, StudyState } from './types';

const DAY = 86_400_000;
const REVIEW_DAYS = [1, 3, 7, 14, 30, 60];

/** Calendar dates intentionally follow the learner's device timezone. */
function localDate(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function emptyStudyState(): StudyState {
  return {
    version: 1,
    questionProgress: {},
    sessions: [],
    activeSession: null,
    bookmarks: [],
    activity: {},
    dailyGoal: 10,
    updatedAt: 0,
  };
}

interface SessionOptions {
  subjectId: string;
  setId: string;
  title: string;
  mode: QuizMode;
  questions: Question[];
  limit?: number;
  timeLimitMinutes?: number;
  now?: number;
}

export function createSession({
  subjectId, setId, title, mode, questions, limit, timeLimitMinutes = 45, now = Date.now(),
}: SessionOptions): QuizSession {
  // The caller supplies the due/wrong queue for daily/review. Preserve its order.
  const unique = questions.filter((question, index, list) => list.findIndex(item => item.id === question.id) === index);
  const eligible = unique.filter(question => mode !== 'exam' || question.status !== 'ambiguous');
  const count = limit === undefined ? eligible.length : Math.max(0, Math.floor(limit));
  const selected = eligible.slice(0, count);
  const id = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `session-${now}-${Math.random().toString(36).slice(2)}`;
  return {
    id, subjectId, setId, title, mode,
    questionIds: selected.map(question => question.id),
    index: 0, answers: {}, startedAt: now,
    ...(mode === 'exam' ? { deadline: now + Math.max(1, timeLimitMinutes) * 60_000 } : {}),
    flagged: [],
    excludedCount: unique.length - eligible.length,
    unscoredQuestionIds: selected.filter(question => question.status === 'ambiguous').map(question => question.id),
  };
}

/** Multi-select answers are correct only when the entire answer set matches. */
export function gradeAnswer(question: Question, selected: string[]): boolean {
  const expected = new Set(question.correctAnswers);
  const actual = new Set(selected);
  if(question.acceptedAnswers?.length)return actual.size===1&&question.acceptedAnswers.includes([...actual][0]);
  return expected.size > 0 && actual.size === expected.size
    && [...actual].every(id => expected.has(id) && question.options.some(option => option.id === id));
}

/** A small deterministic provenance marker, not a security or authentication hash. */
export function questionFingerprint(question: Question): string {
  const content = JSON.stringify([
    question.prompt, question.options.map(option => [option.id, option.text]),
    [...question.correctAnswers].sort(), question.explanation, question.status,
    ...(question.image ? [question.image] : []),
    ...(question.acceptedAnswers?[['any-one',...question.acceptedAnswers.slice().sort()]]:[]),
  ]);
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < content.length; index += 1) {
    const code = content.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
  }
  return `qf1-${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}

function applyProgress(state: StudyState, questionId: string, correct: boolean, scored: boolean, now: number): StudyState {
  const date = localDate(now);
  let questionProgress = state.questionProgress;
  if (scored) {
    const previous = state.questionProgress[questionId];
    const streak = correct ? (previous?.streak ?? 0) + 1 : 0;
    const nextReviewAt = now + (correct ? REVIEW_DAYS[Math.min(streak - 1, REVIEW_DAYS.length - 1)] * DAY : 10 * 60_000);
    questionProgress = {
      ...questionProgress,
      [questionId]: {
        attempts: (previous?.attempts ?? 0) + 1,
        correct: (previous?.correct ?? 0) + Number(correct),
        wrong: (previous?.wrong ?? 0) + Number(!correct),
        streak, lastCorrect: correct, lastAt: now, nextReviewAt,
      },
    };
  }
  return {
    ...state, questionProgress,
    activity: { ...state.activity, [date]: (state.activity[date] ?? 0) + 1 }, updatedAt: now,
  };
}

export function answerSession(
  state: StudyState, session: QuizSession, question: Question, selected: string[], now = Date.now(),
): { state: StudyState; session: QuizSession } {
  if (session.completedAt !== undefined || !session.questionIds.includes(question.id)
    || (session.mode !== 'exam' && Object.hasOwn(session.answers, question.id))
    || (session.mode === 'exam' && session.deadline !== undefined && now >= session.deadline)) {
    return { state, session };
  }
  if (session.mode === 'exam' && selected.length === 0) {
    const answers = { ...session.answers };
    delete answers[question.id];
    const nextSession = { ...session, answers };
    return { state: { ...state, activeSession: nextSession, updatedAt: now }, session: nextSession };
  }
  const scored = question.status !== 'ambiguous' && !(session.unscoredQuestionIds ?? []).includes(question.id);
  const correct = scored && gradeAnswer(question, selected);
  const nextSession: QuizSession = {
    ...session,
    answers: { ...session.answers, [question.id]: {
      selected: [...new Set(selected)], correct, at: now, scored,
      answerKey: [...(question.acceptedAnswers??question.correctAnswers)], questionFingerprint: questionFingerprint(question),
    } },
  };
  const nextState = session.mode === 'exam' ? state : applyProgress(state, question.id, correct, scored, now);
  return {
    state: { ...nextState, activeSession: nextSession, updatedAt: now },
    session: nextSession,
  };
}

export function updateSession(state: StudyState, session: QuizSession): StudyState {
  return { ...state, activeSession: session.completedAt === undefined ? session : null, updatedAt: Date.now() };
}

export function completeSession(
  state: StudyState, session: QuizSession, now = Date.now(),
): { state: StudyState; session: QuizSession } {
  const existing = state.sessions.find(item => item.id === session.id);
  const finished = existing ?? { ...session, completedAt: session.completedAt ?? now };
  let nextState = state;
  if (!existing && session.mode === 'exam') {
    for (const questionId of session.questionIds) {
      const answer = session.answers[questionId];
      if (answer?.selected.length) nextState = applyProgress(nextState, questionId, answer.correct,
        answer.scored !== false && !(session.unscoredQuestionIds ?? []).includes(questionId), now);
    }
  }
  return {
    state: {
      ...nextState, activeSession: null,
      sessions: [finished, ...state.sessions.filter(item => item.id !== finished.id)].slice(0, 100),
      updatedAt: now,
    },
    session: finished,
  };
}

export function sessionStats(session: QuizSession): {
  correct: number; total: number; answered: number; unanswered: number; percent: number; score: number;
} {
  const unscored = new Set(session.unscoredQuestionIds ?? []);
  const graded = session.questionIds.filter(id => !unscored.has(id) && session.answers[id]?.scored !== false);
  const total = graded.length;
  const answered = graded.filter(id => session.answers[id]?.selected.length > 0).length;
  const correct = graded.filter(id => session.answers[id]?.selected.length > 0 && session.answers[id].correct).length;
  return {
    correct, total, answered, unanswered: total - answered,
    percent: total ? Math.round(correct / total * 100) : 0,
    score: total ? Math.round(correct / total * 100) / 10 : 0,
  };
}

export function getWrongQuestions(questions: Question[], state: StudyState): Question[] {
  return questions.filter(question => {
    const progress = state.questionProgress[question.id];
    return question.status !== 'ambiguous' && progress && progress.wrong > 0 && progress.streak < 2;
  });
}

export function getDueQuestions(questions: Question[], state: StudyState, now = Date.now()): Question[] {
  return questions.filter(question => question.status !== 'ambiguous'
    && state.questionProgress[question.id]?.nextReviewAt <= now)
    .sort((a, b) => state.questionProgress[a.id].nextReviewAt - state.questionProgress[b.id].nextReviewAt);
}

export function getStreak(state: StudyState, now = Date.now()): number {
  const day = new Date(now);
  // A streak remains active until the end of the day after the last activity.
  if (!(state.activity[localDate(day.getTime())] > 0)) day.setDate(day.getDate() - 1);
  let streak = 0;
  for (let safety = 0; safety < 36_600 && state.activity[localDate(day.getTime())] > 0; safety += 1) {
    streak += 1;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}

export function getDailyCount(state: StudyState, now = Date.now()): number {
  return state.activity[localDate(now)] ?? 0;
}

export function toggleBookmark(state: StudyState, id: string): StudyState {
  return {
    ...state,
    bookmarks: state.bookmarks.includes(id) ? state.bookmarks.filter(item => item !== id) : [...state.bookmarks, id],
    updatedAt: Date.now(),
  };
}
